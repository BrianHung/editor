import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";

// An upload in one editor, followed from the other through Yjs awareness: Ada pastes a file, Grace
// sees its name while it uploads and then the file. Whether Ada is still at it travels in her
// presence, never in the document, so neither editor's clock decides it.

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
    graceOnline: section.getByRole("switch").nth(1),
  };
};

/** Ada pastes `name` at the end of the first line; Grace sees it uploading, with its name. */
async function adaPastes(page: Page, name: string, type: string) {
  const { ada, grace } = pair(page);
  await expect(grace).toContainText("Two editors", { timeout: 15_000 });
  await ada.locator("p").first().click();
  await page.keyboard.press("End");
  await paste(ada, [[name, type, "bytes"]]);
}

test("a peer sees the file's name, then the file", async ({ page }) => {
  const { ada, grace } = pair(page);
  await adaPastes(page, "report.pdf", "application/pdf");

  // Ada has its progress; Grace has that it is uploading, and which file.
  await expect(ada.locator("[data-node=file][data-status=uploading] [data-slot=file-progress]")).toBeVisible();
  const theirs = grace.locator("[data-node=file]");
  await expect(theirs).toHaveAttribute("data-status", "uploading");
  await expect(theirs.locator("[data-slot=file-name]")).toHaveText("report.pdf");

  await page.clock.runFor(4_000);
  await expect(theirs).toHaveAttribute("data-status", "ready");
  await expect(theirs.locator("a[data-slot=file-link]")).toHaveAttribute("href", /^blob:/);
});

test("a dropped-off uploader shows as unfinished", async ({ page }) => {
  // when the uploader drops off mid-upload, the other sees it didn't finish; when she's back, the file
  const { ada, grace, adaOnline } = pair(page);
  await adaPastes(page, "photo.png", "image/png");
  const theirs = grace.locator("figure[data-node=image]");
  await expect(theirs).toHaveAttribute("data-status", "uploading");
  await expect(theirs.locator("[data-slot=media-upload-name]")).toHaveText("photo.png");

  // Ada's presence leaves with her: Grace can't know she is still at it.
  await adaOnline.click();
  await expect(theirs).toHaveAttribute("data-status", "stale");
  await expect(theirs.getByRole("alert")).toHaveText("Upload didn't finish");
  // Still the box it was uploading in, not a bare line of text.
  const frame = await theirs.locator("[data-slot=media-frame]").boundingBox();
  expect(frame?.height).toBeGreaterThanOrEqual(64);
  await expect(theirs.getByRole("button", { name: "Remove" })).toBeVisible();

  // Offline, Ada's own upload went on and finished; back online, Grace gets the file.
  await page.clock.runFor(4_000);
  await expect(ada.locator("figure[data-node=image]")).toHaveAttribute("data-status", "ready");
  await adaOnline.click();
  await expect(theirs).toHaveAttribute("data-status", "ready");
});

test("an offline peer never calls an upload unfinished", async ({ page }) => {
  // a peer that goes offline mid-upload never calls it unfinished, and has the file when it's back
  const { ada, grace, graceOnline } = pair(page);
  await adaPastes(page, "photo.png", "image/png");
  const theirs = grace.locator("figure[data-node=image]");
  await expect(theirs).toHaveAttribute("data-status", "uploading");

  await graceOnline.click();
  await page.clock.runFor(5 * 60_000);
  await expect(ada.locator("figure[data-node=image]")).toHaveAttribute("data-status", "ready");
  await expect(theirs).toHaveAttribute("data-status", "uploading");

  await graceOnline.click();
  await expect(theirs).toHaveAttribute("data-status", "ready");
});

test("Remove takes away an upload that didn't finish", async ({ page }) => {
  const { grace, adaOnline } = pair(page);
  await adaPastes(page, "photo.png", "image/png");
  const theirs = grace.locator("figure[data-node=image]");
  await expect(theirs).toHaveAttribute("data-status", "uploading");
  await adaOnline.click();
  await theirs.getByRole("button", { name: "Remove" }).click();
  await expect(grace.locator("figure[data-node=image]")).toHaveCount(0);
});
