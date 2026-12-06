import { expect, test } from "@playwright/test";

test("⌘/ opens the block's menu on its search; typing filters; an action keeps the text focused; Escape goes back", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("first");
  await page.keyboard.press("Enter");
  await page.keyboard.type("second");

  await page.keyboard.press("ControlOrMeta+/");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("textbox", { name: "Search actions" })).toBeFocused();
  await page.keyboard.type("dupl");
  await expect(menu.getByRole("menuitem")).toHaveText([/^Duplicate/]);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(text).toBeFocused();

  await page.keyboard.press("ControlOrMeta+/");
  await menu.getByRole("menuitem", { name: /move up/i }).click();
  const paragraphs = text.locator(":scope > p");
  await expect(paragraphs.filter({ hasText: "second" })).toHaveCount(1);
  const order = await paragraphs.allTextContents();
  expect(order.indexOf("second")).toBe(order.indexOf("first") - 1);
  await expect(text).toBeFocused();
  await page.keyboard.type("!");
  await expect(paragraphs.filter({ hasText: /^second!$/ })).toHaveCount(1);
});

test("text color from the toolbar applies to the selection and the menu shows it checked", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("paint me");
  await expect(text.locator("p").last()).toHaveText("paint me");
  for (let i = 0; i < 2; i++) await page.keyboard.press("Shift+ArrowLeft");
  const toolbar = page.locator("[data-slot=bubble-menu]");
  await toolbar.getByRole("button", { name: /^Color/ }).click();
  const red = page.getByRole("menuitemradio", { name: /^Red/ }).first();
  await red.click();
  await expect(text.locator("p").last().locator("[data-text-color]")).toHaveText("me");
  await expect(text).toBeFocused();
  // ⌘⇧H applies the color picked last.
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowLeft");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+Shift+h");
  await expect(text.locator("p").last().locator("[data-text-color]").first()).toHaveText("paint");
  await toolbar.getByRole("button", { name: /^Color/ }).click();
  await expect(page.getByRole("menuitemradio", { name: /^Red/ }).first()).toHaveAttribute("aria-checked", "true");
});

test("a list item's Turn into says it is a list, as the toolbar does", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("- groceries");
  await page.keyboard.press("ControlOrMeta+/");
  await page.getByRole("menuitem", { name: "Turn into" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Bulleted list" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("menuitemradio", { name: "Text" })).toHaveAttribute("aria-checked", "false");
});
