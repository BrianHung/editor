import { expect, type Page, test } from "@playwright/test";
import { docEnd } from "./keys";

// A Wednesday, the day the page thinks it is.
const NOW = new Date(2026, 11, 9, 10, 0);

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(NOW);
  await page.goto("/examples/page-editor/");
  const editor = page.getByLabel("Page text", { exact: true });
  await expect(editor).toBeVisible();
  await editor.locator("p").last().click();
  await page.keyboard.press(docEnd);
  return { editor, errors };
}

const picker = (page: Page) => page.getByRole("dialog", { name: "Date" });

test("@ lists days, and a picked one is a date mention shown relative to today", async ({ page }) => {
  const { editor, errors } = await open(page);
  await page.keyboard.type("Due @");
  const menu = page.getByRole("listbox", { name: "Mentions" });
  // Days first, before the page's people and pages.
  await expect(menu.getByRole("group", { name: "Date" }).getByRole("option")).toHaveText([/^Today/, /^Tomorrow/]);
  await page.keyboard.type("next fri");
  // In the page's locale (en-US): next week's Friday, by its weekday and day.
  await expect(menu.getByRole("option")).toHaveText([/^Friday, Dec 18/]);
  await page.keyboard.press("Enter");
  const mention = editor.locator('[data-mention][data-kind="date"]');
  await expect(mention).toHaveText("@Dec 18");
  await expect(mention.locator("time")).toHaveAttribute("datetime", "2026-12-18");
  await page.keyboard.type("or @tom");
  await page.keyboard.press("Enter");
  await expect(mention).toHaveText(["@Dec 18", "@Tomorrow"]);
  expect(errors).toEqual([]);
});

test("/date puts today in and opens the picker on it; a day picked moves it, and focus comes back to the text", async ({ page }) => {
  const { editor, errors } = await open(page);
  await page.keyboard.type("Ship on /date");
  await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option", { name: /^Date/ })).toBeVisible();
  await page.keyboard.press("Enter");
  const mention = editor.locator('[data-mention][data-kind="date"]');
  await expect(mention).toHaveText("@Today");
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).locator('[data-slot="date-picker-value"]')).toHaveText("December 9, 2026");
  // Its box sits under the mention.
  const [chip, box] = await Promise.all([mention.boundingBox(), picker(page).boundingBox()]);
  expect(box && chip && box.y).toBeGreaterThan((chip?.y ?? 0) + (chip?.height ?? 0) - 1);
  await picker(page)
    .getByRole("button", { name: /December 24/ })
    .click();
  await expect(picker(page)).toBeHidden();
  await expect(mention).toHaveText("@Dec 24");
  await expect(editor).toBeFocused();
  await page.keyboard.type("!");
  await expect(editor.locator("p").last()).toHaveText("Ship on @Dec 24 !");
  expect(errors).toEqual([]);
});

test("a click opens a date's picker, the keys move between days, Enter picks and Escape leaves it as it was", async ({ page }) => {
  const { editor } = await open(page);
  await page.keyboard.type("@tomorrow");
  await page.keyboard.press("Enter");
  const mention = editor.locator('[data-mention][data-kind="date"]');
  await expect(mention).toHaveText("@Tomorrow");
  await mention.click();
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).getByRole("button", { name: /December 10/ })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(mention).toHaveText("@Dec 11");
  await mention.click();
  await expect(picker(page)).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(picker(page)).toBeHidden();
  await expect(mention).toHaveText("@Dec 11");
  await expect(editor).toBeFocused();
});

test("Alt+↓ beside a date opens its picker; the chip says it has one and whether it is open", async ({ page }) => {
  const { editor } = await open(page);
  await page.keyboard.type("@tomorrow");
  await page.keyboard.press("Enter");
  const mention = editor.locator('[data-mention][data-kind="date"]');
  await expect(mention).toHaveAttribute("aria-haspopup", "dialog");
  await expect(mention).toHaveAttribute("aria-expanded", "false");
  // The cursor is after its space: step back beside it.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Alt+ArrowDown");
  await expect(picker(page)).toBeVisible();
  await expect(mention).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(picker(page)).toBeHidden();
  await expect(mention).toHaveAttribute("aria-expanded", "false");
  await expect(editor).toBeFocused();
});
