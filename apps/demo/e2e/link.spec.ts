import { expect, type Page, test } from "@playwright/test";
import { focusSettled } from "./keys";

/** The Notion page's text, with the cursor at its end and the pointer off it. */
async function atEnd(page: Page) {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  // Off the text, so the toolbar a selection opens never comes up under a resting pointer, whose
  // Turn into row opens its menu on hover and takes focus from the text.
  await page.mouse.move(0, 0);
  return text;
}

test("⌘K links the selection; the cursor in the link shows it; Tab moves in, Escape goes back; Remove takes it off", async ({ page }) => {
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

  // The cursor resting in the link shows where it goes; focus stays in the text.
  await page.keyboard.press("ArrowLeft");
  const open = page.getByRole("link", { name: "https://example.com" });
  await expect(open).toBeVisible();
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(text).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(open).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await expect(open).toBeHidden();

  // ⌘K inside the link opens it filled.
  await page.keyboard.press("ControlOrMeta+k");
  await expect(field).toHaveValue("https://example.com");
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await focusSettled(page);

  // Back into the link from outside it, and Remove.
  await page.keyboard.press("ArrowLeft");
  await expect(open).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Remove link" }).click();
  await expect(link).toHaveCount(0);
  await expect(text.locator(":scope > p").last()).toHaveText("see docs");
  await expect(text).toBeFocused();
});

test("Notion's ⌘K lists Recents under the field: typing narrows them, Enter links to the highlighted one", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("see the plan");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+k");
  const recents = page.getByRole("listbox", { name: "Recents" });
  await expect(recents.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.type("r");
  await expect(recents.getByRole("option")).toHaveText(["Roadmap", "Reading list"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(text.locator('a[href="https://www.notion.so/reading-list"]')).toHaveText("plan");
  await expect(text).toBeFocused();
});
