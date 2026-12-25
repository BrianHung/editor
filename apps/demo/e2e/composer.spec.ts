import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";

// Each host's box from the same parts, on a desktop and on a 390px phone, light and dark: the box
// fits its column, its buttons sit inside it in the host's rows, and its keys send.
const sizes = [
  { name: "desktop", viewport: { width: 1280, height: 900 } },
  { name: "phone", viewport: { width: 390, height: 844 } },
] as const;

/** Every edge of `inner` inside `outer`, to the pixel; read in one frame, as the page may be scrolling. */
async function inside(inner: Locator, outer: Locator) {
  const o = await outer.elementHandle();
  return inner.evaluate((i, o) => {
    const [a, b] = [i.getBoundingClientRect(), o!.getBoundingClientRect()];
    return a.left >= b.left - 1 && a.top >= b.top - 1 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1;
  }, o);
}

async function scene(page: Page, style: string) {
  await page.goto(`/gallery/#${style.toLowerCase()}`);
  const region = page.getByRole("region", { name: style }).first();
  const composer = region.locator("[data-slot=message-composer]").first();
  await composer.scrollIntoViewIfNeeded();
  return { region, composer };
}

// Light only: dark changes colors, not where the box and its buttons sit.
for (const { name, viewport } of sizes)
  for (const colorScheme of ["light"] as const)
    test.describe(`${name}, ${colorScheme}`, () => {
      test.use({ viewport, colorScheme });
      const phone = name === "phone";

      test("chat box: one row, then its own row once text wraps", async ({ page }) => {
        // ChatGPT: one row, then the text's own row once it wraps; the model leaves on a phone
        const { region, composer } = await scene(page, "ChatGPT");
        const send = region.getByRole("button", { name: "Send" });
        expect(await inside(send, composer)).toBe(true);
        await expect(region.getByRole("button", { name: "Select ChatGPT model" })).toBeVisible({ visible: !phone });
        await region.getByLabel("Ask ChatGPT").click();
        await page.keyboard.type("A prompt long enough to run past the end of the first line of the box, ".repeat(phone ? 1 : 2));
        await expect(composer).toHaveAttribute("data-multiline", "");
        const [text, plus] = [
          (await region.getByLabel("Ask ChatGPT").boundingBox())!,
          (await region.getByRole("button", { name: "Add files and more" }).boundingBox())!,
        ];
        expect(plus.y).toBeGreaterThan(text.y + text.height - 1);
        expect(await inside(region.getByRole("button", { name: "Send" }), composer)).toBe(true);
        expect((await composer.boundingBox())!.x + (await composer.boundingBox())!.width).toBeLessThanOrEqual(viewport.width);
      });

      test("prompt box: text on top, + and send below", async ({ page }) => {
        const { region, composer } = await scene(page, "Claude");
        const [text, plus, voice] = await Promise.all([
          composer.getByRole("textbox").boundingBox(),
          region.getByRole("button", { name: "Add files, connectors, and more" }).boundingBox(),
          region.getByRole("button", { name: "Use voice mode" }).first().boundingBox(),
        ]);
        expect(plus!.y).toBeGreaterThan(text!.y);
        expect(Math.abs(plus!.y + plus!.height / 2 - (voice!.y + voice!.height / 2))).toBeLessThan(2);
        expect(await inside(region.getByRole("button", { name: "Use voice mode" }).first(), composer)).toBe(true);
        await composer.getByRole("textbox").click();
        await page.keyboard.type("Hello");
        await expect(composer.getByRole("button", { name: "Send" })).toBeEnabled();
      });

      test("message box: send at bottom right; Enter sends", async ({ page }) => {
        const { region, composer } = await scene(page, "Slack");
        const send = region.getByRole("button", { name: "Send now" });
        expect(await inside(send, composer)).toBe(true);
        await region.getByLabel("Message #general").click();
        await page.keyboard.type("From the box");
        await page.keyboard.press("Enter");
        await expect(region.getByText("From the box")).toBeVisible();
        await expect(composer).toHaveAttribute("data-empty", "");
      });

      test("issue comment: ⌘Enter sends; Enter starts a line", async ({ page }) => {
        const { region, composer } = await scene(page, "Linear");
        const box = region.getByLabel("Leave a comment…");
        await box.click();
        await page.keyboard.type("First line");
        await page.keyboard.press("Enter");
        await page.keyboard.type("second");
        await expect(composer).toHaveAttribute("data-multiline", "");
        await page.keyboard.press("ControlOrMeta+Enter");
        await expect(region.getByText("second")).toBeVisible();
        await expect(composer).toHaveAttribute("data-empty", "");
      });

      test("comments: Edit opens a box with Cancel and Save", async ({ page }) => {
        // Notion and Linear comments: Edit opens the comment in a box with Cancel and Save; Escape cancels
        await page.goto("/examples/comment-composer/");
        for (const [i, send] of [
          [0, "ControlOrMeta+Enter"],
          [1, "Enter"],
        ] as const) {
          const thread = page.locator("[data-style]").nth(i);
          await thread.getByRole("button", { name: "Edit" }).click();
          const editor = thread.locator("[data-slot=message-composer][data-editing]");
          await expect(editor.getByRole("button", { name: "Cancel" })).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(editor).toHaveCount(0);
          await thread.getByRole("button", { name: "Edit" }).click();
          await page.keyboard.press("End");
          await page.keyboard.type(" Yes.");
          await page.keyboard.press(send);
          await expect(thread.getByText("Can we ship this on Friday? Yes.")).toBeVisible();
          expect(await inside(thread.locator("[data-slot=message-composer]").last(), thread)).toBe(true);
        }
      });
    });

test("every composer block's sent message keeps its bold and code", async ({ page }) => {
  // a message sent from any composer block shows what its box showed: inline code and bold, in the Gallery's conversations, Linear's comments and each tab's Message composer card
  const boxes = [
    ["Linear", "Leave a comment…", "ControlOrMeta+Enter"],
    ["Slack", "Message #general", "Enter"],
    ["Claude", "How can I help you today?", "Enter"],
    ["ChatGPT", "Ask ChatGPT", "Enter"],
    ...["Notion", "Linear", "Slack", "Claude", "ChatGPT"].map((tab) => [tab, "card", "Enter"] as const),
  ] as const;
  for (const [tab, label, send] of boxes) {
    await page.goto("/gallery/");
    await page.getByRole("tab", { name: tab, exact: true }).click();
    const scene = page.getByRole("region", { name: tab }).first();
    const card = page.locator("[data-slot=card]").filter({ hasText: "Enter sends, Shift+Enter breaks the line." });
    const box = label === "card" ? card.locator("[contenteditable=true]").first() : scene.getByRole("textbox", { name: label }).first();
    await box.scrollIntoViewIfNeeded();
    await box.click();
    const token = `sent${tab}${label === "card" ? "Card" : ""}`;
    // Pasted, as every box takes it: one of them keeps ⌘B to itself.
    await box.evaluate((el, token) => {
      const data = new DataTransfer();
      data.setData("text/html", `<p>${token} run <code>npm i</code> then <strong>bold</strong></p>`);
      data.setData("text/plain", `${token} run npm i then bold`);
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, token);
    await expect(box.locator("code"), `${tab} ${label}`).toHaveText("npm i");
    await page.keyboard.press(send);
    const sent = page.locator("[data-slot=message]").filter({ hasText: token });
    await expect(sent.locator("code"), `${tab} ${label}`).toHaveText("npm i");
    await expect(sent.locator("strong"), `${tab} ${label}`).toHaveText("bold");
  }
});
