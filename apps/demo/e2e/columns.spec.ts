import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { positioned } from "./position";

/** Drag a block by its handle to a point, as a person would. */
async function drag(page: Page, block: Locator, to: { x: number; y: number }) {
  await block.hover();
  const handle = page.getByRole("button", { name: "Block options" });
  const box = await positioned(handle);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  // A drag is not a click: the block's menu stays shut.
  await expect(page.getByRole("menu", { name: "Block" })).toBeHidden();
}

test("a block dropped past another's right edge goes beside", async ({ page }) => {
  // a block dropped past another's right edge goes beside it, and again beside a column
  await page.goto("/examples/columns/");
  const text = page.getByLabel("Columns demo");
  const line = text.locator(":scope > p", { hasText: "Drag this line" });
  const below = text.locator(":scope > p", { hasText: "Or type /" });

  // Past the right edge of the line below: a line down its side, then the two side by side.
  const target = (await below.boundingBox())!;
  await drag(page, line, { x: target.x + target.width + 16, y: target.y + target.height / 2 });
  const row = text.locator(":scope > [data-node=column-list]").nth(1);
  await expect(row.locator(":scope > [data-node=column]")).toHaveText(["Or type / and choose 3 columns.", "Drag this line to the right of the one below."]);

  // Again, into the first row's gap: a third column there, and the row it left gives way.
  const first = text.locator(":scope > [data-node=column-list]").first().locator(":scope > [data-node=column]").first();
  const column = (await first.boundingBox())!;
  await drag(page, row.getByText("Drag this line"), { x: column.x + column.width + 12, y: column.y + 24 });
  await expect(text.locator(":scope > [data-node=column-list]")).toHaveCount(1);
  await expect(text.locator(":scope > [data-node=column-list] > [data-node=column]")).toHaveCount(3);
  await expect(text.locator(":scope > [data-node=column-list] > [data-node=column]").nth(1)).toHaveText("Drag this line to the right of the one below.");
  await expect(text.locator(":scope > p")).toHaveText(["Or type / and choose 3 columns."]);
});

test("the column handle shares the row and stores on release", async ({ page }) => {
  // the handle between two columns shares the row as it is dragged, and stores the widths when it is let go
  await page.goto("/examples/columns/");
  const text = page.getByLabel("Columns demo");
  const columns = text.locator(":scope > [data-node=column-list]").first().locator(":scope > [data-node=column]");
  const [a, b] = [(await columns.nth(0).boundingBox())!, (await columns.nth(1).boundingBox())!];
  // Into the gap: the handle shows over it.
  const gap = { x: (a.x + a.width + b.x) / 2, y: a.y + a.height / 2 };
  await page.mouse.move(gap.x - 40, gap.y);
  await page.mouse.move(gap.x, gap.y, { steps: 4 });
  const handle = page.locator("[data-slot=column-resize]");
  const box = await positioned(handle);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 8 });
  // Drawn as it moves, the handle with the gap; nothing stored yet.
  await expect.poll(async () => (await columns.nth(0).boundingBox())!.width).toBeGreaterThan(a.width + 60);
  await expect(columns.nth(0)).not.toHaveAttribute("data-width");
  expect((await handle.boundingBox())!.x).toBeGreaterThan(box.x + 60);
  await page.mouse.up();
  await expect(columns.nth(0)).toHaveAttribute("data-width", /^0\.[6-9]/);
  expect((await columns.nth(0).boundingBox())!.width).toBeGreaterThan(a.width + 60);
});
