import type { Page } from "@playwright/test";
import { expect, test } from "./test";

/** ChatGPT's new chat, with a message sent: your bubble, then its reply streaming in. */
async function sent(page: Page) {
  await page.goto("/gallery/#chatgpt");
  const scene = page.getByRole("region", { name: "ChatGPT" }).first();
  await scene.getByLabel("Ask ChatGPT").click();
  await page.keyboard.type("How do I rename a **branch**?");
  await page.keyboard.press("Enter");
  return scene;
}

test("Message: a reply streams in under a caret", async ({ page }) => {
  // Message: ChatGPT's reply streams in under a caret, its finished blocks kept as they are, then reads as its Markdown
  const scene = await sent(page);
  // Your message, as the box wrote it, in a bubble at the end of its row.
  const bubble = scene.locator("[data-slot=message][data-variant=bubble]");
  await expect(bubble).toHaveText("How do I rename a branch?");
  await expect(bubble.locator("strong")).toHaveText("branch");
  await expect(bubble.locator("[data-slot=editor-content]")).toHaveAttribute("contenteditable", "false");

  const reply = scene.locator("[data-slot=message]").last();
  await expect(reply).toHaveAttribute("data-streaming", "");
  await expect(reply.locator("[data-slot=message-caret]")).toHaveCount(1);
  // The first paragraph, once the next block has started: the same element to the end.
  const first = reply.locator("[data-slot=editor-content] > p").first();
  await expect(reply.locator("[data-slot=editor-content] > :nth-child(2)")).toBeAttached();
  const marked = await first.evaluate((el) => {
    el.setAttribute("data-test-first", "");
    return el.textContent;
  });
  expect(marked).toContain("Here's the short version.");

  await expect(reply).not.toHaveAttribute("data-streaming", { timeout: 15_000 });
  await expect(reply.locator("[data-slot=message-caret]")).toHaveCount(0);
  await expect(reply.locator("[data-test-first]")).toHaveText(/push the new name and remove the old one:$/);
  await expect(reply.locator("[data-test-first] strong")).toHaveText("push the new name");
  await expect(reply.locator("pre code")).toHaveText("git branch -m old-name new-name\ngit push origin -u new-name\ngit push origin --delete old-name");
  await expect(reply.locator("pre")).toHaveAttribute("data-language", "bash");
  await expect(reply.locator("li")).toHaveCount(2);
  await expect(reply.locator("li em")).toHaveText("check yours");
  // Shown, not edited: no Wrap, and the language can't be changed.
  await expect(reply.getByRole("button", { name: /Language/ })).toHaveAttribute("aria-disabled", "true");
  await expect(reply.locator("[data-slot=code-wrap]")).toHaveCount(0);
});

test("Message: code blocks copy code; across blocks Markdown", async ({ page, context }) => {
  // Message: a code block copies its code, from Copy or from a selection inside it; across blocks, Markdown
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const scene = await sent(page);
  const reply = scene.locator("[data-slot=message]").last();
  await expect(reply).not.toHaveAttribute("data-streaming", { timeout: 15_000 });
  const code = "git branch -m old-name new-name\ngit push origin -u new-name\ngit push origin --delete old-name";

  await reply.locator("pre").hover();
  await reply.getByRole("button", { name: "Copy" }).click();
  await expect(reply.locator("[data-slot=code-copy]")).toHaveAttribute("data-copied", "");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);

  const content = reply.locator("[data-slot=editor-content]");
  // Selects the code alone (`inside`), or from the first paragraph to the end of the code block, and copies.
  const copy = (what: "inside" | "across") =>
    content.evaluate((root, what) => {
      const range = document.createRange();
      const code = root.querySelector("pre code") as Element;
      if (what === "inside") range.selectNodeContents(code);
      else {
        range.setStart(root.querySelector("p") as Element, 0);
        range.setEnd(code, code.childNodes.length);
      }
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
      const data = new DataTransfer();
      root.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
      return { plain: data.getData("text/plain"), html: data.getData("text/html") };
    }, what);

  // The code alone, selected inside the block: the code, exactly, with none of the header.
  const inside = await copy("inside");
  expect(inside.plain).toBe(code);
  expect(inside.html).toContain('<pre data-language="bash">');

  // From the first paragraph through the code: Markdown, marks and all, and no header.
  const across = await copy("across");
  expect(across.plain).toMatch(/^Here's the short version\. .*\*\*push the new name\*\*.*\n\n```bash\ngit branch -m old-name new-name\n/s);
  expect(across.plain).not.toContain("Copy");
});
