import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";

/** Clipboard captures from other apps, which the extensions package's unit tests paste too. */
const fixture = (path: string) => readFileSync(new URL(`../../../packages/extensions/test/fixtures/paste/${path}`, import.meta.url), "utf8");

/** Paste clipboard data at the cursor, through a real paste event. */
const paste = (editor: Locator, data: Record<string, string>) =>
  editor.evaluate((el, data) => {
    const clipboard = new DataTransfer();
    for (const [type, value] of Object.entries(data)) clipboard.setData(type, value);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: clipboard, bubbles: true, cancelable: true }));
  }, data);

/** The Notion scene's page, with the cursor on its empty last line. */
async function atEnd(page: Page) {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  return text;
}

test("Word's list paragraphs paste as nested lists, without the markers Word drew", async ({ page }) => {
  const text = await atEnd(page);
  await paste(text, { "text/html": fixture("word/windows-nested-list.html") });
  const list = text.locator(":scope > ol").last();
  await expect(list.locator(":scope > li")).toHaveCount(2);
  await expect(list.locator(":scope > li").first().locator(":scope > ol > li")).toHaveCount(2);
  await expect(list.locator("ol ol li")).toHaveText(["Parent 1 Child 1 Grandchild 1", "Parent 1 Child 1 Grandchild 2", "Parent 1 Child 1 Grandchild 3"]);
  await expect(list).not.toContainText("·");
});

test("a Google Doc pastes with its headings, marks, to-dos, table and code, and colors from the page's palette", async ({ page }) => {
  const text = await atEnd(page);
  await paste(text, { "text/html": fixture("google-docs/document.html"), "text/plain": fixture("google-docs/document.txt") });
  await expect(text.locator("h1, h2").filter({ hasText: "Paste fixture" })).toHaveCount(1);
  await expect(text.locator("h1 strong, h2 strong")).toHaveCount(0);
  await expect(text.locator("strong", { hasText: "bold" })).toHaveCount(1);
  await expect(text.locator("a", { hasText: "link" }).locator("u")).toHaveCount(0);
  // After the scene's own two to-dos.
  await expect(text.locator("[data-checklist]")).toHaveText(["Write the one-pager", "Ship the gallery", "Done task", "Open task"]);
  await expect(text.locator('[data-checklist][data-checked="true"]', { hasText: "task" })).toHaveText("Done task");
  await expect(text.locator("table")).toHaveCount(1);
  await expect(text.locator("table [colspan='2']")).toHaveCount(1);
  await expect(text.locator("pre")).toContainText("console.log(x);");
  await expect(text.locator('[data-color="red"]')).toHaveText("Red text");
  await expect(text.locator('[data-background="yellow"]')).toHaveText("yellow highlight");
});

test("copied out, to-dos are checkbox lists and colors are written out", async ({ page }) => {
  const text = await atEnd(page);
  await paste(text, { "text/html": fixture("google-docs/document.html") });
  // Copy from the colored line to the last to-do.
  const copied = await text.evaluate(async (el) => {
    const range = document.createRange();
    range.setStartBefore(el.querySelector('[data-color="red"]')!.closest("p")!);
    range.setEndAfter([...el.querySelectorAll("[data-checklist]")].at(-1)!);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    // The editor reads the selection when the browser says it changed.
    await new Promise((resolve) => setTimeout(resolve, 100));
    const data = new DataTransfer();
    el.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
    return { html: data.getData("text/html"), plain: data.getData("text/plain") };
  });
  expect(copied.html).toMatch(
    /<ul data-checklist-list=""><li><input type="checkbox" checked="">\s?Done task<\/li><li><input type="checkbox">\s?Open task<\/li><\/ul>/,
  );
  expect(copied.html).toMatch(/data-color="red" style="color: [^"]+"/);
  expect(copied.plain).toContain("- [x] Done task\n- [ ] Open task");
});
