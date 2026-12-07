import { expect, test } from "@playwright/test";
import { positioned } from "./position";

test("a table of contents link jumps to its heading; the outline lights it and opens from the keyboard", async ({ page }) => {
  await page.goto("/examples/table-of-contents/");
  const text = page.getByLabel("Table of contents demo");
  const box = text.locator("xpath=..");
  const outline = page.getByRole("navigation", { name: "Outline" });

  await page.getByRole("navigation", { name: "Table of contents" }).getByRole("link", { name: "Timeline" }).click();
  const heading = text.getByRole("heading", { name: "Timeline" });
  await expect(heading).toHaveAttribute("data-toc-target", "");
  // It lands near the top of the box it scrolls in.
  // Where the scroll comes to rest.
  const top = (await positioned(heading)).y - (await box.boundingBox())!.y;
  expect(top).toBeGreaterThan(0);
  expect(top).toBeLessThan(100);
  await expect(outline.getByRole("link", { name: "Timeline" })).toHaveAttribute("aria-current", "location");

  // The list is hidden until it has focus or the pointer, and still in the tab order.
  await expect(outline).toHaveCSS("opacity", "0");
  await outline.getByRole("link", { name: "Goals" }).focus();
  await expect(outline).toHaveCSS("opacity", "1");
  await page.keyboard.press("Enter");
  await expect(text.getByRole("heading", { name: "Goals" })).toHaveAttribute("data-toc-target", "");

  // Typing clears the mark and the list follows the edit.
  await page.keyboard.type("Our ");
  await expect(text.locator("[data-toc-target]")).toHaveCount(0);
  await expect(outline.getByRole("link", { name: "Our Goals" })).toBeAttached();
});
