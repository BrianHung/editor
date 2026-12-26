import type { Page } from "@playwright/test";
import { expect, test } from "./test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

async function atEnd(page: Page) {
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  return text;
}

/** The text before and after the cursor in its block. */
const caret = (page: Page) =>
  page.evaluate(() => {
    const sel = getSelection()!;
    const block = sel.anchorNode!.parentElement!.closest("p")!;
    const range = document.createRange();
    range.setStart(block, 0);
    range.setEnd(sel.anchorNode!, sel.anchorOffset);
    return { before: range.toString(), collapsed: sel.isCollapsed };
  });

test("a mention is one character to the cursor", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("hi @gra");
  await page.keyboard.press("Enter");
  await page.keyboard.type("x");
  const mention = text.locator("p").last().locator("[data-node=mention]");
  await expect(mention).toHaveText("@Grace Hopper");
  await expect(mention).toHaveAttribute("contenteditable", "false");

  // ← past the space and the chip lands before it in two presses, never inside its label.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  expect((await caret(page)).before).toBe("hi ");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(mention).toHaveCount(0);
  await expect(text.locator("p").last()).toHaveText("hi x");
});

test("`:` suggests emoji in a grid", async ({ page }) => {
  // `:` suggests emoji by name in a grid; Enter puts the emoji in, Escape leaves what was typed
  const text = await atEnd(page);
  await page.keyboard.type(":smile");
  // Notion's, twelve to a row: rows of cells, the highlighted one the text's active descendant.
  const menu = page.getByRole("grid", { name: "Emoji" });
  await expect(menu).toBeVisible();
  await expect(text).toBeFocused();
  const cell = menu.getByRole("row").first().getByRole("gridcell").first();
  await expect(text).toHaveAttribute("aria-activedescendant", (await cell.getAttribute("id"))!);
  const first = (await cell.textContent())!;
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(text.locator("p").last()).not.toContainText(":smile");
  expect(first).toContain((await text.locator("p").last().textContent())!.trim());

  await page.keyboard.press("Enter");
  await page.keyboard.type(":tada");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(text.locator("p").last()).toHaveText(":tada");
  // Escaped, it stays closed as you go on typing the word.
  await page.keyboard.type("s");
  await expect(menu).toHaveCount(0);
});
