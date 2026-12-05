import { expect, type Locator, type Page, test } from "@playwright/test";

/** Drag a block by its handle to a point, as a person would. */
async function drag(page: Page, block: Locator, to: { x: number; y: number }) {
  await block.hover();
  const handle = page.getByRole("button", { name: "Block options" });
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  // A press on the handle also opens the block's menu; close it, as a person would before the next drag.
  if (await page.getByRole("menu", { name: "Block" }).isVisible()) await page.keyboard.press("Escape");
}

test("a block dropped past another's right edge goes beside it, and again beside a column", async ({ page }) => {
  await page.goto("/docs/columns/");
  const text = page.getByLabel("Columns demo");
  const line = text.locator(":scope > p", { hasText: "Drag this line" });
  const below = text.locator(":scope > p", { hasText: "Or type /" });

  // Past the right edge of the line below: a line down its side, then the two side by side.
  const target = (await below.boundingBox())!;
  await drag(page, line, { x: target.x + target.width + 16, y: target.y + target.height / 2 });
  const row = text.locator(":scope > [data-column-list]").nth(1);
  await expect(row.locator(":scope > [data-column]")).toHaveText(["Or type / and choose 3 columns.", "Drag this line to the right of the one below."]);

  // Again, into the first row's gap: a third column there, and the row it left gives way.
  const first = text.locator(":scope > [data-column-list]").first().locator(":scope > [data-column]").first();
  const column = (await first.boundingBox())!;
  await drag(page, row.getByText("Drag this line"), { x: column.x + column.width + 12, y: column.y + 24 });
  await expect(text.locator(":scope > [data-column-list]")).toHaveCount(1);
  await expect(text.locator(":scope > [data-column-list] > [data-column]")).toHaveCount(3);
  await expect(text.locator(":scope > [data-column-list] > [data-column]").nth(1)).toHaveText("Drag this line to the right of the one below.");
  await expect(text.locator(":scope > p")).toHaveText(["Or type / and choose 3 columns."]);
});
