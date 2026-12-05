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
