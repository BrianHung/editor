import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { focusSettled, lineEnd, selectToLineStart } from "./keys";

// Every package's own shortcut is a named command; the keys example moves each with `bind`. The
// default key no longer does it, the bound one does.

async function open(page: Page) {
  await page.goto("/examples/keys/");
  const text = page.getByLabel("Rebound keys");
  await text.locator("p").last().click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.press(selectToLineStart);
  // Each command here acts on a selection: wait for it to be one.
  await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("rebind me");
  return text;
}

test("editLink: ⌘K no longer opens the link field, ⌘⇧K does", async ({ page }) => {
  await open(page);
  const field = page.getByRole("textbox", { name: "Link" });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(field).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Shift+k");
  await expect(field).toBeFocused();
});
