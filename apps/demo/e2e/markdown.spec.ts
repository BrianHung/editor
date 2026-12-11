import { expect, test } from "@playwright/test";

const lineEnd = process.platform === "darwin" ? "Meta+ArrowRight" : "End";

test("Markdown in and out: the page reads as Markdown as it changes, pasted Markdown becomes blocks, and a copy is Markdown", async ({ page, browserName }) => {
  await page.goto("/examples/markdown/");
  const text = page.getByLabel("Markdown demo");
  const markdown = page.getByLabel("Markdown", { exact: true });
  await expect(text.getByRole("heading", { name: "Release notes" })).toBeVisible();
  await expect(markdown).toContainText("- [x] Tables");
  await expect(markdown).toContainText(':::callout{icon="💡" color="gray"}');
  await expect(markdown).toContainText("| table | `/markdown` |");

  // Typing a Markdown shortcut writes its Markdown.
  await text.getByRole("heading", { name: "Release notes" }).click();
  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.type("## Next");
  await expect(markdown).toContainText("## Next");

  // Pasted Markdown, as plain text, becomes blocks.
  await page.keyboard.press("Enter");
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "- [ ] Pasted to-do\n\n> Quoted");
    document.activeElement?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(text.locator("[data-node=checklist_item]", { hasText: "Pasted to-do" })).toBeVisible();
  await expect(markdown).toContainText("- [ ] Pasted to-do");
  await expect(markdown).toContainText("> Quoted");

  // A copy's plain text is Markdown.
  test.skip(browserName !== "chromium", "Reads the copy event's data in Chromium");
  await text.getByRole("heading", { name: "Release notes" }).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  const copied = await page.evaluate(() => {
    const data = new DataTransfer();
    document.activeElement?.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
    return data.getData("text/plain");
  });
  expect(copied).toContain("# Release notes");
  expect(copied).toContain("- [x] Tables");
});
