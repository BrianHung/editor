import { expect, test } from "@playwright/test";
import { positioned } from "./position";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

/** Show a style's scene: the styles page shows one at a time, under its tab. */
async function openStyle(page: import("@playwright/test").Page, name: string) {
  await page.getByRole("tab", { name }).click();
  return page.getByRole("region", { name });
}

/** Put the cursor on the page's last line, which the demo leaves empty. */
async function atEnd(page: import("@playwright/test").Page) {
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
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
  const box = todos.nth(3).locator("[data-checklist-box]");
  await box.click();
  await expect(todos.nth(3)).toHaveAttribute("data-checked", "true");
  // The text keeps its focus, and every press counts, however quick.
  await expect(text).toBeFocused();
  await box.dblclick();
  await expect(todos.nth(3)).toHaveAttribute("data-checked", "true");
  await box.click();
  await expect(todos.nth(3)).toHaveAttribute("data-checked", "false");
});

test("Tab never leaves the page", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("before");
  await page.keyboard.press("Tab");
  await page.keyboard.type(" after");
  await expect(text).toBeFocused();
  await expect(text.locator("p").last()).toHaveText("before after");
});

test("the toolbar floats over the selection and toggles bold", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("make this bold");
  // Selecting in the same frame as the last keystroke outruns any person; wait for the text.
  await expect(text.locator("p").last()).toHaveText("make this bold");
  const bold = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: "Bold" });
  await expect(bold).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await expect(bold).toHaveAttribute("aria-pressed", "false");
  await bold.click();
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await expect(text.locator("strong")).toHaveText("bold");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(text.locator("strong")).toHaveCount(0);

  // From the keyboard: Alt+F10 goes into the toolbar, the arrows along it, Escape back to the text.
  const toolbar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
  await page.keyboard.press("Alt+F10");
  const turnInto = toolbar.getByRole("button", { name: /^Turn into/ });
  await expect(turnInto).toBeFocused();
  await expect(toolbar.getByRole("group", { name: "Text style" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(toolbar.getByRole("button", { name: "Color" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: "Heading 2", exact: true }).click();
  await expect(text.locator("h2")).toHaveText("make this bold");
  await expect(text).toBeFocused();
  await expect(turnInto).toHaveAccessibleName("Turn into: Heading 2");
  await page.keyboard.press("Alt+F10");
  await expect(turnInto).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await expect(toolbar).toBeVisible();
});

test("Turn into from a bulleted item: the toolbar says Bulleted list, Heading 1 makes it a top-level heading, one undo restores it", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("- before");
  await page.keyboard.press("Enter");
  await page.keyboard.type("milk");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await expect(text.locator("li").filter({ hasText: /^milk$/ })).toHaveCount(1);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");

  const turnInto = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: /^Turn into/ });
  await expect(turnInto).toHaveAccessibleName("Turn into: Bulleted list");
  await turnInto.click();
  await expect(page.getByRole("menuitemradio", { name: "Bulleted list" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("menuitemradio", { name: "Text", exact: true })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("menuitemradio", { name: "Heading 1", exact: true }).click();

  await expect(text.locator(":scope > h1:not([data-page-title])")).toHaveText("milk");
  await expect(text.locator("li").filter({ hasText: /^milk$/ })).toHaveCount(0);
  await expect(text.locator("li").filter({ hasText: /^(before|after)$/ })).toHaveCount(2);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(text.locator("h1").filter({ hasText: "milk" })).toHaveCount(0);
  await expect(text.locator("li").filter({ hasText: /^milk$/ })).toHaveCount(1);
});

test("the message box is the same editor with fewer extensions: Enter sends, Shift+Enter starts a line, where `- ` starts a list", async ({ page }) => {
  const slack = await openStyle(page, "Slack");
  const box = slack.getByLabel("Message #general");
  await box.click();
  await page.keyboard.type("[] not a to-do here");
  await expect(box.getByRole("checkbox")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("hello");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("there");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("- a list");
  await expect(box.locator("li")).toHaveText("a list");
  await page.keyboard.press("Enter");
  const sent = slack.locator('[data-slot="message-text"]').last();
  await expect(sent).toHaveText("hello\nthere\na list", { useInnerText: true });
  await expect(sent.locator("li")).toHaveText("a list");
  await expect(box).toHaveText("");
});

test("`/` opens the block menu at the cursor; typing filters, the arrows and Enter pick", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("/");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu).toBeVisible();
  await expect(text).toHaveAttribute("aria-controls", (await menu.getAttribute("id"))!);
  await expect(text).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("group", { name: "Basic blocks" })).toBeVisible();
  await page.keyboard.type("head");
  // Headings 1 to 3, then toggle headings 1 to 3.
  await expect(menu.getByRole("option")).toHaveCount(6);
  await page.keyboard.press("ArrowDown");
  const highlighted = menu.locator("[role=option][data-highlighted]");
  await expect(highlighted).toHaveText(/Heading 2/);
  // Focus stays in the text, which points a screen reader at the highlighted option.
  await expect(text).toBeFocused();
  await expect(text).toHaveAttribute("aria-activedescendant", (await highlighted.getAttribute("id"))!);
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await page.keyboard.type("Notes");
  await expect(text.locator("h2")).toHaveText("Notes");
  // The menu sits next to the `/`, below it or (near the window's bottom) above, never over the line.
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(menu).toBeVisible();
  const line = (await text.locator("p").last().boundingBox())!;
  const box = await positioned(menu);
  expect(box.y >= line.y + line.height - 1 || box.y + box.height <= line.y + 1).toBe(true);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(text.locator("p").last()).toHaveText("/");
});

test("`@` in a message box mentions someone, then Enter sends", async ({ page }) => {
  const slack = await openStyle(page, "Slack");
  await slack.getByLabel("Message #general").click();
  await page.keyboard.type("thanks @gra");
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(page.getByRole("option")).toContainText("Grace Hopper");
  await page.keyboard.press("Enter");
  await page.keyboard.type("!");
  await page.keyboard.press("Enter");
  await expect(slack.locator('[data-slot="message-text"]').last()).toHaveText("thanks @Grace Hopper !");
});
