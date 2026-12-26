import type { Locator } from "@playwright/test";
import { expect, test } from "./test";

/** Files in a DataTransfer, made in the page: `[name, type, text]`. */
type Files = [name: string, type: string, text: string][];

/** Paste files at the cursor, as the clipboard of a file manager gives them. */
const paste = (editor: Locator, files: Files) =>
  editor.evaluate((el, files) => {
    const data = new DataTransfer();
    for (const [name, type, text] of files) data.items.add(new File([text], name, { type }));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, files);

/** Drop files onto a line of the editor, at its middle. */
const drop = (target: Locator, files: Files) =>
  target.evaluate((el, files) => {
    const data = new DataTransfer();
    for (const [name, type, text] of files) data.items.add(new File([text], name, { type }));
    const box = el.getBoundingClientRect();
    const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
    el.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, ...at }));
  }, files);

test("a pasted file shows upload, then downloads by name", async ({ page }) => {
  // a pasted file becomes a file block that shows its upload, then downloads by its name; an image stays an image
  await page.goto("/examples/file/");
  const editor = page.getByLabel("File demo");
  await editor.locator("p").last().click();
  await paste(editor, [
    ["notes.txt", "text/plain", "Hello from a file."],
    ["dot.png", "image/png", "\x89PNG"],
  ]);
  const file = editor.locator("[data-node=file]", { hasText: "notes.txt" });
  // At once, before its upload is done: its name, and how far it has got.
  await expect(file.getByRole("progressbar")).toBeVisible();
  await expect(editor.locator("[data-node=image], [data-status=uploading] img")).toHaveCount(1);
  const link = file.getByRole("link", { name: /notes\.txt/ });
  await expect(link).toContainText("18 B");
  const download = page.waitForEvent("download");
  await link.click();
  expect((await download).suggestedFilename()).toBe("notes.txt");
});

test("a failed dropped upload offers Retry", async ({ page }) => {
  await page.goto("/examples/file/");
  const editor = page.getByLabel("File demo");
  await drop(editor.locator("p").first(), [["fail-once.pdf", "application/pdf", "%PDF-1.4"]]);
  const file = editor.locator("[data-node=file]", { hasText: "fail-once.pdf" });
  await expect(file.getByRole("alert")).toHaveText("Upload failed");
  await file.getByRole("button", { name: "Retry" }).click();
  await expect(file.getByRole("link", { name: /fail-once\.pdf/ })).toBeVisible();
});
