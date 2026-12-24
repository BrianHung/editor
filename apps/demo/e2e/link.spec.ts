import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { focusSettled, lineEnd } from "./keys";

/** The Notion page's text, with the cursor at its end. */
async function atEnd(page: Page) {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  return text;
}

test("⌘K links, edits and removes links with a card", { tag: "@landing" }, async ({ page }) => {
  // ⌘K links the selection; a cursor in the link shows no card, the pointer resting on it shows one; ⌘K there edits it, and an emptied field removes it
  const text = await atEnd(page);
  await page.keyboard.type("see docs");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");

  await page.keyboard.press("ControlOrMeta+k");
  // With suggestions under it, the field is a combobox: the highlighted one is read out.
  const field = page.getByRole("combobox", { name: "Link" });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  await page.keyboard.type("javascript:alert(1)");
  await page.keyboard.press("Enter");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.fill("example.com");
  await page.keyboard.press("Enter");
  const link = text.locator('a[href="https://example.com"]');
  await expect(link).toHaveText("docs");
  await expect(text).toBeFocused();
  await focusSettled(page);

  // As Notion's: the cursor resting in the link opens nothing; the pointer resting on it opens one card.
  await page.keyboard.press("ArrowLeft");
  const popover = page.locator("[data-slot=link-popover]");
  const card = page.locator("[data-slot=link-preview]");
  await page.waitForTimeout(600);
  await expect(popover).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await link.hover();
  await expect(card).toHaveCount(1);
  await expect(card.getByRole("button", { name: "Copy link" })).toBeVisible();
  await expect(popover).toHaveCount(0);

  // ⌘K inside the link opens it filled, and the card over it goes: one card for a link at a time.
  await page.keyboard.press("ControlOrMeta+k");
  await expect(field).toHaveValue("https://example.com");
  await expect(card).toHaveCount(0);
  await link.hover();
  await page.waitForTimeout(600);
  await expect(card).toHaveCount(0);
  await field.fill("");
  await page.keyboard.press("Enter");
  await expect(link).toHaveCount(0);
  await expect(text.locator(":scope > p").last()).toHaveText("see docs");
  await expect(text).toBeFocused();
});

test("the link popover's Tab, Escape and Remove", async ({ page }) => {
  // on its own, the link popover shows the link a cursor rests in: Tab moves in, Escape goes back, Remove takes it off
  await page.goto("/examples/link-popover/");
  const text = page.getByLabel("Link popover demo");
  await text.getByText("this link").click();
  const open = page.getByRole("link", { name: "https://prosemirror.net" });
  await expect(open).toBeVisible();
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(text).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(open).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await expect(open).toBeHidden();
  // Out of the link and back into it, and Remove.
  await page.keyboard.press(lineEnd);
  await text.getByText("this link").click();
  await page.getByRole("button", { name: "Remove link" }).click();
  await expect(text.locator("a")).toHaveCount(0);
  await expect(text).toBeFocused();
});

test("page ⌘K lists recents to link to", async ({ page }) => {
  // Notion's ⌘K lists Recents under the field: typing narrows them, Enter links to the highlighted one
  const text = await atEnd(page);
  await page.keyboard.type("see the plan");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+k");
  const recents = page.getByRole("listbox", { name: "Recents" });
  await expect(recents.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Recents", { exact: true })).toBeVisible();
  await page.keyboard.type("r");
  await expect(recents.getByRole("option")).toHaveText(["Roadmap", "Reading list"]);
  // Searching, the list has no heading, as Notion's.
  await expect(page.getByText("Recents", { exact: true })).toBeHidden();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(text.locator('a[href="https://www.notion.so/reading-list"]')).toHaveText("plan");
  await expect(text).toBeFocused();
});

test("page ⌘K offers a typed address after the pages", async ({ page }) => {
  // Notion's ⌘K offers an address typed in as a web page, after the pages, and Enter links to it
  const text = await atEnd(page);
  await page.keyboard.type("see the site");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("example.com");
  const rows = page.getByRole("listbox", { name: "Recents" }).getByRole("option");
  await expect(rows.last()).toHaveText(/example\.com\s*Link to web page/);
  await expect(rows.last()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(text.locator('a[href="https://example.com"]')).toHaveText("site");
});

test("page link card has the address, Copy and Edit", async ({ page }) => {
  // Notion's card under a link the pointer rests on has the address, Copy and Edit; Edit opens the link's field
  const text = await atEnd(page);
  await page.keyboard.type("see the site");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("example.com");
  await page.keyboard.press("Enter");
  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Enter");
  await focusSettled(page);
  await text.locator('a[href="https://example.com"]').hover();
  const card = page.locator("[data-base-ui-portal]").filter({ hasText: "https://example.com" });
  await expect(card.getByRole("button", { name: "Copy link" })).toBeVisible();
  // A pill as wide as what it holds, 4px in, its text 12/16px, as Notion's (200 by 32px).
  const popup = card.locator("[data-side]").last();
  // Once it has grown in from 98%.
  await expect.poll(async () => (await popup.boundingBox())!.height).toBeCloseTo(32, 0);
  expect((await popup.boundingBox())!.width).toBeLessThan(240);
  expect(await popup.evaluate((el) => [getComputedStyle(el).padding, getComputedStyle(el).fontSize, getComputedStyle(el).lineHeight])).toEqual([
    "4px",
    "12px",
    "16px",
  ]);
  await card.getByRole("button", { name: "Edit link" }).click();
  const field = page.getByRole("combobox", { name: "Link" });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("https://example.com");
});
