import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

/** Put the cursor on the page's last line, which the demo leaves empty. */
async function atEnd(page: import("@playwright/test").Page) {
  const text = page.getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  return text;
}

test("Markdown as you type, in a real browser", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("## Steps");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two **bold** and `code`");
  await expect(text.locator("h2")).toHaveText("Steps");
  await expect(text.locator("ul li")).toHaveText(["one", "two bold and code"]);
  await expect(text.locator("strong")).toHaveText("bold");
  await expect(text.locator("li code")).toHaveText("code");
});

test("to-dos continue on Enter, end on an empty one, and tick on a click", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("[] first");
  await page.keyboard.press("Enter");
  await page.keyboard.type("second");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  const todos = text.locator("[data-checklist]");
  await expect(todos).toHaveCount(4);
  await expect(text.locator("p").last()).toHaveText("after");
  await todos.nth(3).locator("[data-checklist-box]").click();
  await expect(todos.nth(3)).toHaveAttribute("data-checked", "true");
});

test("Tab never leaves the page", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("before");
  await page.keyboard.press("Tab");
  await page.keyboard.type(" after");
  await expect(text).toBeFocused();
  await expect(text.locator("p").last()).toHaveText("before after");
});

test("the toolbar shows and toggles bold on the selection", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("make this bold");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  const bold = page.getByRole("button", { name: "Bold" });
  await expect(bold).toHaveAttribute("aria-pressed", "false");
  await bold.click();
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await expect(text.locator("strong")).toHaveText("bold");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(text.locator("strong")).toHaveCount(0);
});

test("the message box is the same editor with fewer extensions: Enter sends, Shift+Enter breaks the line", async ({ page }) => {
  const box = page.getByLabel("Message #general");
  await box.click();
  await page.keyboard.type("## not a heading here");
  await expect(box.locator("h2")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("hello");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("there");
  await page.keyboard.press("Enter");
  await expect(page.locator(".messages li")).toHaveText(["hello\nthere"]);
  await expect(box).toHaveText("");
});
