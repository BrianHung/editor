import { expect, test } from "@playwright/test";

test("a Mermaid block draws its diagram with view modes", async ({ page }) => {
  // a Mermaid code block draws its diagram under the code, and shows only the diagram or only the code from its header
  await page.goto("/examples/code-block/");
  const text = page.getByLabel("Mermaid demo");
  const block = text.locator("pre[data-language=mermaid]");
  const code = block.locator("> code");
  const diagram = block.getByRole("img", { name: "Diagram" });
  await block.scrollIntoViewIfNeeded();
  await expect(diagram.locator("svg")).toBeVisible();
  await expect(diagram).toContainText("Published");
  await expect(code).toBeVisible();

  await block.hover();
  await block.getByRole("button", { name: "Show: Split" }).click();
  await page.getByRole("menuitemradio", { name: "Preview" }).click();
  await expect(code).toBeHidden();
  await expect(diagram).toBeVisible();

  await block.hover();
  await block.getByRole("button", { name: "Show: Preview" }).click();
  await page.getByRole("menuitemradio", { name: "Code" }).click();
  await expect(code).toBeVisible();
  await expect(diagram).toBeHidden();
});

test("an expanded diagram zooms, closes and downloads", async ({ page }) => {
  // a diagram expands over the page, zooms by halves from its bar or a click, closes with Escape, and downloads as a JPEG
  await page.goto("/examples/code-block/");
  const block = page.getByLabel("Mermaid demo").locator("pre[data-language=mermaid]");
  await block.scrollIntoViewIfNeeded();
  await expect(block.getByRole("img", { name: "Diagram" }).locator("svg")).toBeVisible();

  await block.hover();
  const download = page.waitForEvent("download");
  await block.getByRole("button", { name: "Download diagram as JPEG" }).click();
  expect((await download).suggestedFilename()).toBe("diagram.jpg");

  await block.hover();
  await block.getByRole("button", { name: "Expand diagram" }).click();
  const viewer = page.getByRole("dialog", { name: "Diagram" });
  const zoom = viewer.getByRole("button", { name: "Reset zoom" });
  await expect(zoom).toHaveText("100%");
  await viewer.getByRole("button", { name: "Zoom in" }).click();
  await expect(zoom).toHaveText("150%");
  await viewer.getByRole("img", { name: "Diagram" }).click();
  await expect(zoom).toHaveText("200%");
  await zoom.click();
  await expect(zoom).toHaveText("100%");
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
});
