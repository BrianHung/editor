import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { focusSettled } from "./keys";
import { positioned } from "./position";

// The link-paste example's resolveLink answers after a second for the pages it knows, and fails
// for any other; the clock is installed so a test says when that second passes.

/** Paste plain text at the cursor, through a real paste event. */
const paste = (editor: Locator, text: string) =>
  editor.evaluate((el, text) => {
    const clipboard = new DataTransfer();
    clipboard.setData("text/plain", text);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: clipboard, bubbles: true, cancelable: true }));
  }, text);

async function open(page: Page) {
  await page.clock.install();
  await page.goto("/examples/link-paste/");
  const editor = page.getByLabel("Link paste demo");
  const menu = page.getByRole("listbox", { name: "Paste as" });
  /** Put the cursor at the end of the first line's text, which wraps. */
  const inText = async () => {
    await editor.locator("p").first().click();
    await editor.evaluate((el) => {
      const text = el.querySelector("p")?.lastChild;
      if (text) getSelection()?.collapse(text, text.textContent?.length ?? 0);
    });
  };
  /** Put the cursor on the empty last line. */
  const onEmptyLine = () => editor.locator("p").last().click();
  return { editor, menu, inText, onEmptyLine };
}

const options = (menu: Locator) => menu.getByRole("option");

test("Mention in a line makes a chip that fills its title", async ({ page }) => {
  // in a line of text, Mention makes a chip with the page's host, then its title and icon
  const { editor, menu, inText } = await open(page);
  await inText();
  await paste(editor, "https://prosemirror.net/");
  await expect(options(menu)).toHaveText(["Mention", "URL"]);
  await expect(options(menu).first()).toHaveAttribute("aria-selected", "true");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  const mention = editor.locator('[data-node=mention][data-kind="link"]');
  await expect(mention).toHaveText("prosemirror.net");
  await expect(mention).toHaveAttribute("data-loading", "");
  await page.clock.runFor(1000);
  await expect(mention).toHaveText("ProseMirror");
  await expect(mention).not.toHaveAttribute("data-loading");
  await expect(mention.locator("img")).toHaveAttribute("src", "https://prosemirror.net/favicon.ico");
  // Typing goes on after it.
  await page.keyboard.type("!");
  await expect(editor.locator("p").first()).toContainText("ProseMirror!");
});

test("a page that can't be looked up shows its address", async ({ page }) => {
  const { editor, menu, inText } = await open(page);
  await inText();
  await paste(editor, "https://example.com/missing");
  await menu.getByRole("option", { name: "Mention" }).click();
  const mention = editor.locator('[data-node=mention][data-kind="link"]');
  await expect(mention).toHaveText("example.com");
  await page.clock.runFor(1000);
  await expect(mention).toHaveText("https://example.com/missing");
  await expect(mention.locator("img")).toHaveCount(0);
});

test("an empty line offers Bookmark and Embed", async ({ page }) => {
  const { editor, menu, onEmptyLine } = await open(page);
  await onEmptyLine();
  await paste(editor, "https://prosemirror.net/");
  await expect(options(menu)).toHaveText(["Mention", "URL", "Bookmark"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(options(menu).nth(2)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(editor.locator("[data-node=bookmark]")).toHaveCount(1);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor.locator("[data-node=bookmark]")).toHaveCount(0);
  await expect(editor.locator('a[href="https://prosemirror.net/"]')).toHaveCount(1);
});

test("Embed turns a video's link into its player", async ({ page }) => {
  const { editor, menu, onEmptyLine } = await open(page);
  await onEmptyLine();
  await paste(editor, "https://www.youtube.com/watch?v=aqz-KE-bpKQ");
  await expect(options(menu)).toHaveText(["Mention", "URL", "Bookmark", "Embed"]);
  await menu.getByRole("option", { name: "Embed" }).click();
  await expect(editor.locator("[data-node=embed]")).toHaveCount(1);
});

test("URL, Escape and typing on each keep the link", async ({ page }) => {
  const { editor, menu, inText } = await open(page);
  const links = editor.locator('a[href="https://prosemirror.net/"]');
  await inText();
  await paste(editor, "https://prosemirror.net/");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  await expect(links).toHaveCount(1);

  // A space between, or the same link pasted again runs on as one.
  await page.keyboard.type(" ");
  await paste(editor, "https://prosemirror.net/");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(links).toHaveCount(2);

  await page.keyboard.type(" ");
  await paste(editor, "https://prosemirror.net/");
  await expect(menu).toBeVisible();
  await page.keyboard.type(" ok");
  await expect(menu).toBeHidden();
  await expect(links).toHaveCount(3);
  await expect(editor.locator("[data-node=mention]")).toHaveCount(0);
});

test("a link pasted over text links it with no menu", async ({ page }) => {
  const { editor, menu } = await open(page);
  await editor.locator("p").first().click();
  // After the editor writes its own selection back on focus, which would undo this one.
  await focusSettled(page);
  await editor.evaluate((el) => {
    const text = el.querySelector("p")?.firstChild;
    if (text) getSelection()?.setBaseAndExtent(text, 0, text, 4);
  });
  await paste(editor, "https://prosemirror.net/");
  await expect(editor.locator('a[href="https://prosemirror.net/"]')).toHaveText("Copy");
  await expect(menu).toBeHidden();
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test("the menu fits the screen, under the link", async ({ page }) => {
    const { editor, menu, onEmptyLine } = await open(page);
    await onEmptyLine();
    await paste(editor, "https://www.youtube.com/watch?v=aqz-KE-bpKQ");
    await expect(options(menu)).toHaveCount(4);
    const box = await positioned(menu);
    const link = await editor.locator("a").last().boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(box.y).toBeGreaterThanOrEqual(link!.y + link!.height - 1);
    await menu.getByRole("option", { name: "Mention" }).tap();
    await expect(editor.locator('[data-node=mention][data-kind="link"]')).toHaveText("www.youtube.com");
  });
});
