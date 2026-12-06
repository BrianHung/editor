import { expect, type Page, test } from "@playwright/test";

/** Where the open menu's box (its list's, or with `card`, its bordered card's) sits from the chip's box (the trigger and its query) in a style's scene. */
async function offset(page: Page, scene: string, typed: string, menu: string, card = false) {
  await page.goto("/");
  await page.getByRole("tab", { name: scene }).click();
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
  // The menu has stopped moving: its box is the same a frame later.
  let last = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify(await list.boundingBox());
      const still = now === last;
      last = now;
      return still;
    })
    .toBe(true);
  const c = (await chip.boundingBox())!;
  const m = (await (card ? page.locator("[data-menu]").filter({ has: list }) : list).boundingBox())!;
  return { dx: m.x - c.x, dy: m.y - (c.y + c.height) };
}

test("Notion: the menu's edge is 1px left of the chip and 6.5px below it, for / and @", async ({ page }) => {
  for (const [typed, menu] of [
    [" /", "Blocks"],
    [" @", "People"],
  ] as const) {
    const { dx, dy } = await offset(page, "Notion", typed, menu);
    expect(dx).toBeCloseTo(-1, 0);
    expect(dy).toBeCloseTo(6.5, 0);
  }
});

test("Linear: the menu's edge is on the chip's and 4px below it", async ({ page }) => {
  // Measured as Linear's: the card's outer edge, border and all.
  const { dx, dy } = await offset(page, "Linear", "/", "Blocks", true);
  expect(dx).toBeCloseTo(0, 0);
  expect(dy).toBeCloseTo(4, 0);
});

test("Gallery: an @ menu over a message box sits above the whole box, not over its top edge", async ({ page }) => {
  for (const [style, gap] of [["linear", 4]] as const) {
    await page.goto(`/gallery/#${style}`);
    const card = page.locator("[data-slot=card]").filter({ has: page.getByRole("heading", { name: "Mention menu" }) });
    const box = card.locator("[data-slot=message-composer]");
    // The bordered card around the list (the slash card's menu is open on the page too).
    const menu = page.locator("[data-menu=people]");
    await card.scrollIntoViewIfNeeded();
    await expect(menu).toBeVisible();
    const b = (await box.boundingBox())!;
    const m = (await menu.boundingBox())!;
    expect(b.y - (m.y + m.height)).toBeCloseTo(gap, 0);
  }
});
