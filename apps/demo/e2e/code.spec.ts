import { expect, test } from "./test";
import { positioned, toMiddle } from "./position";

/** A new code block on the page's last line, with the cursor in it. */
async function codeBlock(page: import("@playwright/test").Page) {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  // In the middle of the window, so a menu has room below and doesn't flip above.
  await text.evaluate((el) => (getSelection()?.focusNode?.parentElement ?? el).scrollIntoView({ block: "center" }));
  await page.keyboard.type("```");
  const pre = text.locator("pre").last();
  await expect(pre).toBeVisible();
  return { text, pre };
}

test("the language combobox filters, picks and returns focus", { tag: "@landing" }, async ({ page }) => {
  // the language button opens a combobox under it; typing filters, Enter picks, focus goes back to the code
  const { pre } = await codeBlock(page);
  const button = pre.getByRole("button", { name: /^Language:/ });
  await toMiddle(button);
  await button.click();
  const search = page.getByRole("combobox", { name: "Search languages" });
  await expect(search).toBeFocused();
  const [b, s] = [(await button.boundingBox())!, await positioned(search)];
  expect(s.y).toBeGreaterThan(b.y + b.height);
  await page.keyboard.type("pyth");
  await expect(page.getByRole("option")).toHaveText(["Python"]);
  await page.keyboard.press("Enter");
  await expect(search).toHaveCount(0);
  await expect(pre).toHaveAttribute("data-language", "python");
  await expect(pre.getByRole("button", { name: "Language: Python" })).toBeVisible();
  await page.keyboard.type("x = 1");
  await expect(pre.locator("code")).toHaveText("x = 1");
});

test("Enter on a control in the text presses it, editing nothing", async ({ page }) => {
  // a focused Language button opens on Enter, as on Space, and adds no line; so does a toggle's arrow fold
  const { text, pre } = await codeBlock(page);
  await page.keyboard.type("let z = 1;");
  const code = pre.locator("code");
  const button = pre.getByRole("button", { name: /^Language:/ });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "Search languages" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(code).toHaveText("let z = 1;");

  await page.goto("/");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("> folded title");
  const item = text.locator('[data-list-kind="toggle"]').last();
  const arrow = item.getByRole("button", { name: "Contents" });
  await expect(arrow).toHaveAttribute("aria-expanded", "true");
  await arrow.focus();
  await page.keyboard.press("Enter");
  await expect(arrow).toHaveAttribute("aria-expanded", "false");
  await expect(item).toHaveText("folded title");
});

test("a new block starts in JavaScript, then the last pick", async ({ page }) => {
  // a new block starts in JavaScript, highlighted, as Notion's first does; then in the language picked last, across visits
  const { text, pre } = await codeBlock(page);
  await expect(pre).toHaveAttribute("data-language", "javascript");
  await page.keyboard.type("const a = 1");
  await expect.poll(() => pre.locator("[data-code-token]").count()).toBeGreaterThan(0);
  await pre.getByRole("button", { name: /^Language:/ }).click();
  await page.keyboard.type("pyth");
  await page.keyboard.press("Enter");
  await page.reload();
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("```");
  await expect(text.locator("pre").last()).toHaveAttribute("data-language", "python");
});

test("Escape closes into code; a click closes elsewhere", async ({ page }) => {
  const { text, pre } = await codeBlock(page);
  await pre.getByRole("button", { name: /^Language:/ }).click();
  const search = page.getByRole("combobox", { name: "Search languages" });
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  await page.keyboard.type("a");
  await expect(pre.locator("code")).toHaveText("a");

  await pre.getByRole("button", { name: /^Language:/ }).click();
  await expect(search).toBeFocused();
  await text.locator("h1, p").first().click();
  await expect(search).toHaveCount(0);
  await expect(pre).not.toHaveAttribute("data-menu-open", "");
});

test("the header wraps code; its ⋯ menu adds an undoable caption", async ({ page }) => {
  // the header's Wrap button wraps the code, and the block's short ⋯ menu gives it a caption, a line of text under it that takes the cursor and undoes as text
  const { text, pre } = await codeBlock(page);
  await page.keyboard.type("x = 1");
  const wrap = pre.getByRole("button", { name: "Wrap code" });
  await wrap.click();
  await expect(pre).toHaveAttribute("data-wrap", "");
  await expect(wrap).toHaveAttribute("aria-pressed", "true");
  await pre.getByRole("button", { name: "Block actions" }).click();
  await page.getByRole("menuitem", { name: /Caption/ }).click();
  // The caption is a node: a figure holds the code and its figcaption, and the cursor is in it.
  const caption = text.locator("figure figcaption");
  await expect(caption).toHaveCount(1);
  await expect(text).toBeFocused();
  await page.keyboard.type("A note");
  await expect(caption).toHaveText("A note");
  // Escape goes back to the code.
  await page.keyboard.press("Escape");
  await page.keyboard.type("!");
  await expect(pre.locator("code")).toHaveText("x = 1!");
  await expect(caption).toHaveText("A note");

  // Undo takes the "!" back, then the caption.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(pre.locator("code")).toHaveText("x = 1");
  await expect(caption).toHaveText("A note");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(text.locator("figcaption", { hasText: "A note" })).toHaveCount(0);
});
