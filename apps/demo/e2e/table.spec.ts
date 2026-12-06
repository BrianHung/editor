import { expect, test } from "@playwright/test";

test("a row's grip opens its menu under it; an item acts on that row; Escape closes into the text", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const table = text.locator("table").last();
  await expect(table.locator("tr")).toHaveCount(3);

  await table.locator("td").first().hover();
  const grip = page.getByRole("button", { name: "Row 1 options" });
  await grip.click();
  const menu = page.getByRole("menu", { name: "Row 1" });
  await expect(menu).toBeVisible();
  expect((await menu.boundingBox())!.y).toBeGreaterThan((await grip.boundingBox())!.y);
  await menu.getByRole("menuitem", { name: "Insert below" }).click();
  await expect(menu).toHaveCount(0);
  await expect(table.locator("tr")).toHaveCount(4);

  await table.locator("td").first().hover();
  await grip.click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(text).toBeFocused();
});

test("dragging the row bar adds rows as it goes, one undo takes them back, and the controls still work after", async ({ page }) => {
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
  const box = (await bar.boundingBox())!;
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

test("dragging the column bar adds columns as it goes, keeps them on release, one undo takes them back, and the controls still work after", async ({
  page,
}) => {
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
  const box = (await bar.boundingBox())!;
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

test("↓ from the last row of a table that ends the page leaves it for a new paragraph", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  await expect(text.locator(":scope > :last-child table")).toHaveCount(1);
  await text.locator("tr").last().locator("td").first().click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("after");
  await expect(text.locator(":scope > p").last()).toHaveText("after");
  await expect(text.locator("table").last().locator("tr")).toHaveCount(3);
});
