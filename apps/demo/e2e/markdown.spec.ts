import { expect, test } from "@playwright/test";

const lineEnd = process.platform === "darwin" ? "Meta+ArrowRight" : "End";

test("Markdown in and out of the page", { tag: "@landing" }, async ({ page, browserName }) => {
  // Markdown in and out: the page reads as Markdown as it changes, pasted Markdown becomes blocks, and a copy is Markdown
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

  // Pasted Markdown, as plain text, becomes blocks: at the end of a line with words, a heading
  // first in it starts its own block rather than giving its words to the line; one line of words joins it.
  const paste = (plain: string) =>
    page.evaluate((plain) => {
      const data = new DataTransfer();
      data.setData("text/plain", plain);
      document.activeElement?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, plain);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Then");
  await paste("# Pasted heading\n\n- [ ] Pasted to-do\n\n> Quoted");
  await expect(text.getByRole("heading", { name: "Pasted heading", level: 1 })).toBeVisible();
  await expect(text.locator("p", { hasText: /^Then$/ })).toBeVisible();
  await expect(text.locator("[data-node=checklist_item]", { hasText: "Pasted to-do" })).toBeVisible();
  await expect(markdown).toContainText("Then\n\n# Pasted heading\n\n- [ ] Pasted to-do");
  await expect(markdown).toContainText("> Quoted");
  await text.locator("p", { hasText: /^Then$/ }).click();
  await page.keyboard.press(lineEnd);
  await page.keyboard.type(" ");
  await paste("**and** more");
  await expect(markdown).toContainText("Then **and** more\n");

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
