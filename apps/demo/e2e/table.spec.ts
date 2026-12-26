import type { Locator } from "@playwright/test";
import { expect, test } from "./test";
import { positioned, toMiddle } from "./position";

test("a row grip opens its menu; Escape returns to text", async ({ page }) => {
  // a row's grip opens its menu under it; an item acts on that row; Escape closes into the text
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  await expect(table.locator("tr")).toHaveCount(3);

  await toMiddle(table);
  await table.locator("td").first().hover();
  const grip = page.getByRole("button", { name: "Row 1 options" });
  await grip.click();
  const menu = page.getByRole("menu", { name: "Row 1" });
  await expect(menu).toBeVisible();
  expect((await positioned(menu)).y).toBeGreaterThan((await grip.boundingBox())!.y);
  await menu.getByRole("menuitem", { name: "Insert below" }).click();
  await expect(menu).toHaveCount(0);
  await expect(table.locator("tr")).toHaveCount(4);

  await table.locator("td").first().hover();
  await grip.click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(text).toBeFocused();
});

test("after a line menu closes, a click places the cursor", async ({ page }) => {
  // after a line's menu closes, a click in another cell puts the cursor there before the next key
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  await expect(table.locator("tr")).toHaveCount(3);
  await page.keyboard.type("first");

  await table.locator("td").first().hover();
  await page.getByRole("button", { name: "Row 1 options" }).click();
  await expect(page.getByRole("menu", { name: "Row 1" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  // The row stays selected until the click: keys typed right after it go where it landed, not into the row.
  const target = table.locator("tr").nth(2).locator("td").nth(1);
  await target.click();
  await page.keyboard.type("second");
  await expect(target).toHaveText("second");
  await expect(table.locator("td").first()).toHaveText("first");
});

test("the row bar adds rows in one undo step", { tag: "@landing" }, async ({ page }) => {
  // dragging the row bar adds rows as it goes, one undo takes them back, and the controls still work after
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  const rows = table.locator("tr");
  await expect(rows).toHaveCount(3);

  // In the last row the bar under the table shows; the drag goes by the last row's height.
  await table.locator("tr").last().locator("td").first().hover();
  const bar = page.getByRole("button", { name: "Add a row" });
  await expect(bar).toHaveCSS("opacity", "1");
  const box = await positioned(bar);
  const step = (await rows.last().boundingBox())!.height;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + step, { steps: 5 });
  await expect(rows).toHaveCount(4);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + step * 2.5, { steps: 5 });
  await expect(rows).toHaveCount(6);
  await page.mouse.up();
  await expect(rows).toHaveCount(6);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(rows).toHaveCount(3);

  // After the drag the bar still clicks, once, and a grip still opens its menu.
  await table.locator("tr").last().locator("td").first().hover();
  await bar.click();
  await expect(rows).toHaveCount(4);
  await table.locator("td").first().hover();
  await page.getByRole("button", { name: "Row 1 options" }).click();
  await expect(page.getByRole("menu", { name: "Row 1" })).toBeVisible();
});

test("the column bar adds columns in one undo step", async ({ page }) => {
  // dragging the column bar adds columns as it goes, keeps them on release, one undo takes them back, and the controls still work after
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  const columns = table.locator("tr").first().locator("td, th");
  await expect(columns).toHaveCount(3);

  // In the last column the bar at the table's right shows; the drag goes 120px a column.
  await table.locator("tr").first().locator("td, th").last().hover();
  const bar = page.getByRole("button", { name: "Add a column" });
  await expect(bar).toHaveCSS("opacity", "1");
  const box = await positioned(bar);
  const step = 120;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + step, box.y + box.height / 2, { steps: 5 });
  await expect(columns).toHaveCount(4);
  await page.mouse.move(box.x + box.width / 2 + step * 2.5, box.y + box.height / 2, { steps: 5 });
  await expect(columns).toHaveCount(6);
  await page.mouse.up();
  await expect(columns).toHaveCount(6);
  // Still there once the release has settled, not only in the frame after it.
  await page.waitForTimeout(300);
  await expect(columns).toHaveCount(6);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(columns).toHaveCount(3);

  // After the drag the bar still clicks, once, and a grip still opens its menu.
  await table.locator("tr").first().locator("td, th").last().hover();
  await bar.click();
  await expect(columns).toHaveCount(4);
  await table.locator("td, th").first().hover();
  await page.getByRole("button", { name: "Column 1 options" }).click();
  await expect(page.getByRole("menu", { name: "Column 1" })).toBeVisible();
});

test("↓ moves down cells and leaves a final table", async ({ page }) => {
  // ↓ goes to the cell below, and from the last row of a table that ends the page leaves it for a new paragraph
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const rows = text.locator(":scope > :last-child table tr");
  await expect(rows).toHaveCount(3);
  await rows.nth(1).locator("td").first().click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("below");
  await expect(rows.last().locator("td").first()).toHaveText("below");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("after");
  await expect(text.locator(":scope > p").last()).toHaveText("after");
  await expect(text.locator("table").last().locator("tr")).toHaveCount(3);
});

test("the Header row switch pins and fixes the first row", async ({ page }) => {
  // the Header row switch makes the first row header cells that nothing goes above, and the header row stays in view while the table scrolls
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  await expect(table.locator("tr")).toHaveCount(3);
  // Tab in the last cell adds a row: make the table taller than the page.
  await table.locator("tr").last().locator("td").last().click();
  for (let i = 0; i < 40 * 3; i++) await page.keyboard.press("Tab");
  await expect(table.locator("tr")).toHaveCount(43);

  await table.locator("td").first().scrollIntoViewIfNeeded();
  await table.locator("td").first().hover();
  await page.getByRole("button", { name: "Row 1 options" }).click();
  const menu = page.getByRole("menu", { name: "Row 1" });
  const header = menu.getByRole("menuitemcheckbox", { name: "Header row" });
  await expect(header).not.toBeChecked();
  await header.click();
  await expect(header).toBeChecked();
  await expect(table.locator("tr").first().locator("th")).toHaveCount(3);
  // Nothing goes in above a header row.
  await expect(menu.getByRole("menuitem", { name: "Insert above" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await table.locator("tr").nth(35).scrollIntoViewIfNeeded();
  await expect(table).toHaveAttribute("data-stuck", "");
  const first = (await table.locator("th").first().boundingBox())!;
  const area = (await table.boundingBox())!;
  // The header row has moved down from the table's top, which has scrolled out of view, to stay in view.
  expect(area.y).toBeLessThan(0);
  expect(first.y).toBeGreaterThan(area.y + 100);
  expect(first.y).toBeGreaterThanOrEqual(-1);
});

test("grip drags move rows and columns, one undo each", async ({ page }) => {
  // dragging a row's grip moves the row, and a column's the column, with a line where it lands; one undo each puts it back
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  const rows = table.locator("tr");
  await expect(rows).toHaveCount(3);
  await page.keyboard.type("a");
  await page.keyboard.press("Tab");
  await page.keyboard.type("b");
  const cells = () => rows.evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td, th")].map((td) => td.textContent)));

  // The first row's grip, dragged to the last row: a line under it while held, the row there on release.
  await rows.first().locator("td").first().hover();
  const grip = await positioned(page.getByRole("button", { name: "Row 1 options" }));
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  const last = (await rows.last().boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, last.y + last.height / 2, { steps: 5 });
  const line = await positioned(page.locator("[data-slot=table-drop]"));
  expect(Math.abs(line.y + line.height / 2 - (last.y + last.height))).toBeLessThan(2);
  await page.mouse.up();
  await expect(page.locator("[data-slot=table-drop]")).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect((await cells()).map((row) => row.join(""))).toEqual(["", "", "ab"]);
  await page.keyboard.press("ControlOrMeta+z");
  expect((await cells())[0]).toEqual(["a", "b", ""]);

  // The first column's grip, dragged to the second column. The undo scrolls the page a row, and the
  // next layout (the grips going, or coming back on the hover) scrolls it back, which can leave the
  // pointer off the table: hovered again once the table is still.
  await rows.first().locator("td").first().hover();
  await positioned(table);
  await rows.first().locator("td").first().hover();
  const column = await positioned(page.getByRole("button", { name: "Column 1 options" }));
  const second = (await rows.first().locator("td").nth(1).boundingBox())!;
  await page.mouse.move(column.x + column.width / 2, column.y + column.height / 2);
  await page.mouse.down();
  await page.mouse.move(second.x + second.width / 2, column.y + column.height / 2, { steps: 5 });
  await page.mouse.up();
  expect((await cells())[0]).toEqual(["b", "a", ""]);
});

test("a row grip selects and rings the row's cells", { tag: "@landing" }, async ({ page }) => {
  // a row's grip selects the row's cells, ringed in blue with no tint as Notion's are, without scrolling the page
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  await toMiddle(table);
  await table.locator("td").first().hover();
  const scrolled = () =>
    page.evaluate(() => [window.scrollY, ...[...document.querySelectorAll("*")].filter((el) => el.scrollTop > 0).map((el) => el.scrollTop)].join());
  const before = await scrolled();
  await page.getByRole("button", { name: "Row 1 options" }).click();
  const cells = table.locator("tr").first().locator(".selectedCell");
  await expect(cells).toHaveCount(await table.locator("tr").first().locator("td, th").count());
  const ring = (cell: Locator) =>
    cell.evaluate((el) => {
      const after = getComputedStyle(el, "::after");
      return [after.backgroundColor, after.borderTopWidth, after.borderBottomWidth, after.borderLeftWidth, after.borderRightWidth, after.borderTopColor];
    });
  // The ring goes around the whole row: top and bottom on every cell, the ends on the first and last.
  expect(await ring(cells.first())).toEqual(["rgba(0, 0, 0, 0)", "2px", "2px", "2px", "0px", "rgb(35, 131, 226)"]);
  expect(await ring(cells.nth(1))).toEqual(["rgba(0, 0, 0, 0)", "2px", "2px", "0px", "0px", "rgb(35, 131, 226)"]);
  expect(await scrolled()).toBe(before);
});

// A wide editor stretched the table's columns in proportion to the widths they were given, so a
// border dragged left 60px widened its column (210 to 270): the table dropped the width
// prosemirror-tables gives it.
test("a border dragged in a wide editor moves as far as the pointer", async ({ page }) => {
  // in an editor wider than the table, dragging a column's border left narrows that column by as much
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/examples/page-editor/");
  const text = page.getByLabel("Page text").first();
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  await expect(table.locator("tr")).toHaveCount(3);
  const cell = table.locator("td").first();
  const widths = () =>
    table
      .locator("tr")
      .first()
      .locator("td, th")
      .evaluateAll((cells) => cells.map((c) => c.getBoundingClientRect().width));
  const [before = 0, ...rest] = await widths();
  const box = (await cell.boundingBox())!;
  const x = box.x + box.width - 1;
  const y = box.y + box.height / 2;
  await page.mouse.move(x - 10, y);
  await page.mouse.move(x, y);
  await expect(text).toHaveAttribute("data-column-resizing", "");
  await page.mouse.down();
  await page.mouse.move(x - 30, y, { steps: 4 });
  await page.mouse.move(x - 60, y, { steps: 4 });
  await page.mouse.up();
  const [after = 0, ...others] = await widths();
  expect(after).toBeCloseTo(before - 60, -1);
  // The others keep the table's room between them: none narrows.
  for (const [i, width] of others.entries()) expect(width).toBeGreaterThanOrEqual((rest[i] ?? 0) - 1);
});
