import { expect, type Locator, type Page, test } from "@playwright/test";

// An upload in one editor, followed from the other: Ada pastes a file, Grace sees its name while it
// uploads and then the file; when Ada goes away mid-upload, Grace sees it didn't finish.

/** Paste files at the cursor, as the clipboard of a file manager gives them: `[name, type, text]`. */
const paste = (editor: Locator, files: [string, string, string][]) =>
  editor.evaluate((el, files) => {
    const data = new DataTransfer();
    for (const [name, type, text] of files) data.items.add(new File([text], name, { type }));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, files);

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto("/examples/collaboration/");
});

const pair = (page: Page) => {
  const section = page.getByRole("region", { name: "Yjs" });
  return {
    ada: section.getByRole("textbox", { name: "Ada's editor" }),
    grace: section.getByRole("textbox", { name: "Grace's editor" }),
    adaOnline: section.getByRole("switch").first(),
  };
};

test("another peer sees the file's name while it uploads, then the file", async ({ page }) => {
  const { ada, grace } = pair(page);
  await expect(grace).toContainText("Two editors", { timeout: 15_000 });
  await ada.locator("p").first().click();
  await page.keyboard.press("End");
  await paste(ada, [["report.pdf", "application/pdf", "%PDF-1.4"]]);

  // Ada has its progress; Grace has that it is uploading, and which file.
  await expect(ada.locator("[data-file][data-status=uploading] [data-slot=file-progress]")).toBeVisible();
  const theirs = grace.locator("[data-file]");
  await expect(theirs).toHaveAttribute("data-status", "uploading");
  await expect(theirs.locator("[data-slot=file-name]")).toHaveText("report.pdf");

  await page.clock.runFor(4_000);
  await expect(theirs).toHaveAttribute("data-status", "ready");
  await expect(theirs.locator("a[data-slot=file-link]")).toHaveAttribute("href", /^blob:/);
});

test("an upload whose uploader went away shows as unfinished, with Remove", async ({ page }) => {
  const { ada, grace, adaOnline } = pair(page);
  await expect(grace).toContainText("Two editors", { timeout: 15_000 });
  await ada.locator("p").first().click();
  await page.keyboard.press("End");
  await paste(ada, [["photo.png", "image/png", "\x89PNG"]]);
  const theirs = grace.locator("figure[data-image]");
  await expect(theirs).toHaveAttribute("data-status", "uploading");
  await expect(theirs.locator("[data-slot=media-upload-name]")).toHaveText("photo.png");

  // Ada drops off the network mid-upload: her lease stops reaching Grace.
  await adaOnline.click();
  await page.clock.runFor(60_000);
  await expect(theirs).toHaveAttribute("data-status", "uploading");
  await page.clock.runFor(61_000);
  await expect(theirs).toHaveAttribute("data-status", "stale");
  await expect(theirs.getByRole("alert")).toHaveText("Upload didn't finish");
  // Offline, Ada's own upload went on and finished.
  await expect(ada.locator("figure[data-image]")).toHaveAttribute("data-status", "ready");

  await theirs.getByRole("button", { name: "Remove" }).click();
  await expect(grace.locator("figure[data-image]")).toHaveCount(0);
});
