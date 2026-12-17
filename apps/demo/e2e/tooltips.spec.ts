import { expect, test } from "@playwright/test";
import { positioned } from "./position";

test("page: the handle's buttons have tooltips", async ({ page }) => {
  // Notion: the handle's buttons say what they do, under them, after the pointer rests
  await page.goto("/");
  await page.getByRole("tab", { name: "Notion", exact: true }).click();
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > :not([data-node=title])").first().hover();
  const drag = page.getByRole("button", { name: "Block options" });
  const box = await positioned(drag);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 2 });
  const tip = page.locator("[data-slot=editor-tooltip]");
  await expect(tip).toHaveText(/Drag to move\s*Click or ⌘\/ to open menu/);
  expect((await positioned(tip)).y).toBeGreaterThan(box.y + box.height);
  // The button keeps its name: the tooltip only shows.
  await expect(drag).toHaveAccessibleName("Block options");
});

test("issue: a toolbar tooltip shows name and keys", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear", exact: true }).click();
  await page
    .getByRole("region", { name: "Linear" })
    .getByLabel("Issue description")
    .locator(":scope > p")
    .first()
    .dblclick({ position: { x: 12, y: 10 } }); // the first word
  const bold = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: "Bold" });
  await expect(bold).toBeVisible();
  // Once the toolbar has settled over the selection, the pointer comes to rest on the button.
  await positioned(bold);
  await bold.hover();
  const tip = page.locator("[data-slot=editor-tooltip]");
  await expect(tip).toContainText("Bold");
  await expect(tip.locator("kbd")).toHaveText(["⌘", "B"]);
  const b = (await bold.boundingBox())!;
  const t = await positioned(tip);
  expect(t.y + t.height).toBeLessThan(b.y);
});
