import { expect, type Page, test } from "@playwright/test";

// The gallery's Notion scene, wide enough for the page's 708px text column and its 96px gutters.
const notion = async (page: Page) => {
  await page.goto("/gallery/#notion");
  return page.getByRole("region", { name: "Notion" }).first();
};

test("a table wider than the text column reaches past it and scrolls sideways, its first column under the text", async ({ page }) => {
  const text = (await notion(page)).getByLabel("Page text");
  const paragraph = text.locator(":scope > p").first();
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const area = text.locator("[data-table]").last();
  const table = area.locator("table");
  await expect(table.locator("tr")).toHaveCount(3);

  // Columns are 120px: eleven of them are wider than any page in the scene.
  for (let i = 0; i < 8; i++) {
    await table.locator("tr").first().locator("td").last().hover();
    await page.getByRole("button", { name: "Add a column" }).click();
  }
  await expect(table.locator("tr").first().locator("td")).toHaveCount(11);
  // Adding columns may scroll the area to the new one: start from its left end.
  await area.evaluate((el) => {
    el.scrollLeft = 0;
  });
  const column = (await paragraph.boundingBox())!;
  const before = (await table.boundingBox())!;
  const scroll = (await area.boundingBox())!;
  // The scroll area spans the page past both sides of the text column; the table starts 8px in from it.
  expect(scroll.x).toBeLessThan(column.x - 20);
  expect(scroll.x + scroll.width).toBeGreaterThan(column.x + column.width + 20);
  expect(Math.abs(before.x - (column.x + 8))).toBeLessThan(1);
  expect(before.width).toBeGreaterThan(scroll.width);

  const { scrollWidth, clientWidth } = await area.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
  expect(scrollWidth).toBeGreaterThan(clientWidth);
  await area.evaluate((el) => {
    el.scrollLeft = 200;
  });
  await expect.poll(async () => (await table.boundingBox())!.x).toBeCloseTo(before.x - 200, 0);
});

test("Full width in the page menu widens the text column and the title with it, and undoes in one step", async ({ page }) => {
  const scene = await notion(page);
  const text = scene.getByLabel("Page text");
  const paragraph = text.locator(":scope > p").first();
  const title = scene.getByRole("heading", { name: "Launch plan", level: 1 });
  await expect.poll(async () => Math.round((await paragraph.boundingBox())!.width)).toBe(708);

  await scene.getByRole("button", { name: "Page settings" }).click();
  const fullWidth = page.getByRole("menuitemcheckbox", { name: "Full width" });
  await expect(fullWidth).toHaveAttribute("aria-checked", "false");
  await fullWidth.click();
  await expect(fullWidth).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(text).toHaveAttribute("data-full-width", "");

  const wide = (await paragraph.boundingBox())!;
  expect(wide.width).toBeGreaterThan(708);
  // The title keeps to the same column: same left edge, same width.
  const heading = (await title.boundingBox())!;
  expect(Math.abs(heading.x - wide.x)).toBeLessThan(1);
  expect(Math.abs(heading.width - wide.width)).toBeLessThan(1);

  await paragraph.click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(text).not.toHaveAttribute("data-full-width");
  expect(Math.round((await paragraph.boundingBox())!.width)).toBe(708);
});
