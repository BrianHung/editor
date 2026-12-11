import { expect, type Locator, type Page, test } from "@playwright/test";
import { positioned, toMiddle } from "./position";

// The message-composer examples: what the box's menus open against, the attachment tray, and the
// box on a phone.

/** The example that holds `locator`'s box: each export of demo.tsx is drawn in its own. */
const composerOf = (text: Locator) => text.locator("xpath=ancestor::*[@data-slot='message-composer'][1]");

async function anchorExample(page: Page) {
  await page.goto("/examples/message-composer/");
  const text = page.getByRole("textbox", { name: "Type / or @" });
  // At the window's foot, as a message box sits, so menus have room above the strip over it.
  await text.evaluate((el) => el.scrollIntoView({ block: "end" }));
  return { text, composer: composerOf(text), strip: page.getByTestId("anchor-element") };
}

/** The open `/` menu's card, where it settled. */
async function openSlash(page: Page, text: Locator, typed = "Hello /") {
  await text.click();
  await page.keyboard.type(typed);
  const list = page.getByRole("listbox", { name: "Blocks" });
  await expect(list).toBeVisible();
  return positioned(page.locator("[data-menu=blocks]").filter({ has: list }));
}

test.describe("menu anchor", () => {
  test("caret: the menu opens at the query, clear of the box's top", async ({ page }) => {
    const { text, composer } = await anchorExample(page);
    await expect(composer).toHaveAttribute("data-menu-anchor", "caret");
    const menu = await openSlash(page, text);
    const chip = (await text.locator("[data-autocomplete-query]").boundingBox())!;
    const box = (await composer.boundingBox())!;
    expect(menu.x).toBeCloseTo(chip.x, 0);
    expect(box.y - (menu.y + menu.height)).toBeCloseTo(4, 0);
  });

  test("box: the menu opens above the whole box, its edge on the box's", async ({ page }) => {
    const { text, composer } = await anchorExample(page);
    await page.getByRole("button", { name: "Box" }).click();
    await expect(composer).toHaveAttribute("data-menu-anchor", "box");
    const menu = await openSlash(page, text);
    const box = (await composer.boundingBox())!;
    expect(menu.x).toBeCloseTo(box.x, 0);
    expect(box.y - (menu.y + menu.height)).toBeCloseTo(4, 0);
  });

  test("element: the menu opens against the app's element, and @ does too", async ({ page }) => {
    const { text, composer, strip } = await anchorExample(page);
    await page.getByRole("button", { name: "Element" }).click();
    await expect(composer).toHaveAttribute("data-menu-anchor", "element");
    const menu = await openSlash(page, text);
    const at = (await strip.boundingBox())!;
    expect(menu.x).toBeCloseTo(at.x, 0);
    expect(at.y - (menu.y + menu.height)).toBeCloseTo(4, 0);
    await page.keyboard.press("Escape");
    await page.keyboard.type(" @");
    const people = page.getByRole("listbox", { name: "People" });
    await expect(people).toBeVisible();
    const p = await positioned(page.locator("[data-menu]").filter({ has: people }));
    expect(p.x).toBeCloseTo(at.x, 0);
  });
});
