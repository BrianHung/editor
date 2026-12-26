import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { positioned } from "./position";

/** Where the open menu's box (its list's, or with `card`, its bordered card's) sits from the chip's box (the trigger and its query) in a style's scene. */
async function offset(page: Page, scene: string, typed: string, menu: string, card = false) {
  await page.goto("/");
  await page.getByRole("tab", { name: scene, exact: true }).click();
  // The page's text in Notion, the comment box in Linear.
  const text =
    scene === "Notion"
      ? page.getByRole("region", { name: scene }).getByLabel("Page text")
      : page.getByRole("region", { name: scene }).getByRole("textbox").last();
  await (scene === "Notion" ? text.locator(":scope > p").last() : text).click();
  // In the middle of the window, so the menu has room below and doesn't flip above.
  await text.evaluate((el) => (getSelection()?.focusNode?.parentElement ?? el).scrollIntoView({ block: "center" }));
  await page.keyboard.press("End");
  await page.keyboard.type(typed);
  const chip = text.locator("[data-autocomplete-query]");
  const list = page.getByRole("listbox", { name: menu });
  await expect(list).toBeVisible();
  const m = await positioned(card ? page.locator("[data-menu]").filter({ has: list }) : list);
  const c = (await chip.boundingBox())!;
  return { dx: m.x - c.x, dy: m.y - (c.y + c.height) };
}

test("page: menus sit 1px left, 6.5px below the chip", async ({ page }) => {
  for (const [typed, menu] of [
    [" /", "Blocks"],
    [" @", "Mentions"],
  ] as const) {
    const { dx, dy } = await offset(page, "Notion", typed, menu);
    expect(dx).toBeCloseTo(-1, 0);
    // Placed on whole pixels from a chip at a fractional one, so up to half a pixel either way.
    expect(Math.abs(dy - 6.5)).toBeLessThanOrEqual(0.5);
  }
});

test("issue: menus sit on the chip's edge, 4px below", async ({ page }) => {
  // Measured as Linear's: the card's outer edge, border and all.
  const { dx, dy } = await offset(page, "Linear", "/", "Blocks", true);
  expect(dx).toBeCloseTo(0, 0);
  expect(dy).toBeCloseTo(4, 0);
});

test("Gallery: an @ menu sits above the whole message box", async ({ page }) => {
  // Gallery: an @ menu over a message box sits above the whole box, not over its top edge
  for (const [style, gap] of [["linear", 4]] as const) {
    await page.goto(`/gallery/#${style}`);
    const card = page.locator("[data-slot=card]").filter({ has: page.getByRole("heading", { name: "Mention menu" }) });
    const box = card.locator("[data-slot=message-composer]");
    // The bordered card around the list (the slash card's menu is open on the page too).
    const menu = page.locator("[data-menu=people]");
    await card.scrollIntoViewIfNeeded();
    await expect(menu).toBeVisible();
    const m = await positioned(menu);
    const b = (await box.boundingBox())!;
    expect(b.y - (m.y + m.height)).toBeCloseTo(gap, 0);
  }
});
