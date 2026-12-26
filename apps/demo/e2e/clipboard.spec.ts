import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";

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

test("word processor lists paste nested without markers", async ({ page }) => {
  const text = await atEnd(page);
  await paste(text, { "text/html": fixture("word/windows-nested-list.html") });
  // The scene's lists are flat: each item holds the items under it.
  const ordered = '[data-list-kind="ordered"]';
  const items = text.locator(`:scope > ${ordered}`);
  await expect(items).toHaveCount(2);
  await expect(items.first().locator(`:scope > .list-content > ${ordered}`)).toHaveCount(2);
  await expect(text.locator(`${ordered} ${ordered} ${ordered}`)).toHaveText([
    "Parent 1 Child 1 Grandchild 1",
    "Parent 1 Child 1 Grandchild 2",
    "Parent 1 Child 1 Grandchild 3",
  ]);
  await expect(items.first()).not.toContainText("·");
});

test("an online document pastes with its formatting", { tag: "@landing" }, async ({ page }) => {
  // a Google Doc pastes with its headings, marks, to-dos, table and code, and colors from the page's palette
  const text = await atEnd(page);
  await paste(text, { "text/html": fixture("google-docs/document.html"), "text/plain": fixture("google-docs/document.txt") });
  await expect(text.locator("h1, h2").filter({ hasText: "Paste fixture" })).toHaveCount(1);
  await expect(text.locator("h1 strong, h2 strong")).toHaveCount(0);
  await expect(text.locator("strong", { hasText: "bold" })).toHaveCount(1);
  await expect(text.locator("a", { hasText: "link" }).locator("u")).toHaveCount(0);
  // After the scene's own two to-dos.
  const todos = text.locator('[data-list-kind="task"] > .list-content > p');
  await expect(todos).toHaveText(["Write the one-pager", "Ship the gallery", "Done task", "Open task"]);
  await expect(text.locator("[data-list-checked]", { hasText: "task" })).toHaveText("Done task");
  await expect(text.locator("table")).toHaveCount(1);
  await expect(text.locator("table [colspan='2']")).toHaveCount(1);
  await expect(text.locator("pre")).toContainText("console.log(x);");
  await expect(text.locator('[data-color="red"]')).toHaveText("Red text");
  await expect(text.locator('[data-background="yellow"]')).toHaveText("yellow highlight");
});

test("copied out, to-dos are checkboxes and colors written", async ({ page }) => {
  const text = await atEnd(page);
  await paste(text, { "text/html": fixture("google-docs/document.html") });
  // Copy from the colored line to the last to-do.
  const copied = await text.evaluate(async (el) => {
    const range = document.createRange();
    range.setStartBefore(el.querySelector('[data-color="red"]')!.closest("p")!);
    range.setEndAfter([...el.querySelectorAll('[data-list-kind="task"]')].at(-1)!);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    // The editor reads the selection when the browser says it changed.
    await new Promise((resolve) => setTimeout(resolve, 100));
    const data = new DataTransfer();
    el.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
    return { html: data.getData("text/html"), plain: data.getData("text/plain") };
  });
  expect(copied.html).toMatch(
    /<ul><li><input type="checkbox" checked=""><p[^>]*>Done task<\/p><\/li><li><input type="checkbox"><p[^>]*>Open task<\/p><\/li><\/ul>/,
  );
  expect(copied.html).toMatch(/data-color="red" style="color: [^"]+"/);
  expect(copied.plain).toContain("- [x] Done task\n- [ ] Open task");
});
