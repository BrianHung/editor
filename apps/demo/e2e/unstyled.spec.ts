import { expect, test } from "./test";

// The parts alone, with only the packages' base sheet (/unstyled/): the editor works without a class
// or a look of the registry's.
test("the bare parts type, open the / menu, format, undo and keep focus", { tag: "@landing" }, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/unstyled/");
  const text = page.getByRole("textbox", { name: "Notes" });
  await expect(page.getByRole("toolbar", { name: "Formatting" })).toBeVisible();
  // the base sheet: the text keeps its spaces and wraps, and nothing of Tailwind's is on the page
  await expect(text).toHaveCSS("white-space", "pre-wrap");
  expect(await page.evaluate(() => [...document.styleSheets].some((s) => [...s.cssRules].some((r) => r.cssText.includes("--tw-"))))).toBe(false);

  await text.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" More");
  await expect(text).toContainText("Type here, or / for a block. More");

  // the / menu: a listbox, its options by the keys, Enter picks
  await page.keyboard.press("Enter");
  await page.keyboard.type("/head");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option")).toHaveText(["Heading 1", "Heading 2"]);
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("option", { name: "Heading 2" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  await expect(text.locator("h2")).toHaveCount(1);
  await page.keyboard.type("Title");
  await expect(text.locator("h2")).toHaveText("Title");
  await expect(text).toBeFocused();

  // the toolbar: a pressed button, by its label, and focus back in the text
  await page.keyboard.press("Shift+Home");
  const bold = page.getByRole("button", { name: "Bold" });
  await bold.click();
  await expect(text.locator("h2 strong")).toHaveText("Title");
  await expect(bold).toHaveAttribute("aria-pressed", "true");

  // undo walks it back
  await text.focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(text.locator("h2 strong")).toHaveCount(0);
  expect(errors).toEqual([]);
});
