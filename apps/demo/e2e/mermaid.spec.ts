import { expect, test } from "@playwright/test";

test("a Mermaid code block draws its diagram under the code, and shows only the diagram or only the code from its header", async ({ page }) => {
  await page.goto("/docs/code-block/");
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
