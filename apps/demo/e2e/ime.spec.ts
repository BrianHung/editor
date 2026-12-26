import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";

// Safari sends the Enter that commits Japanese, Chinese or Korean text after `compositionend`, as a
// plain Enter. That Enter is the IME's: a field of its own (a link's, an equation's) acts on the next.
test.skip(({ browserName }) => browserName !== "webkit", "Safari's order of composition events");

/** Compose `text` into `field` as an IME does, up to its `compositionend`; the committing Enter is the test's to press. */
async function compose(page: Page, field: Locator, text: string) {
  await field.evaluate((input: HTMLInputElement | HTMLTextAreaElement, composed) => {
    input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Process", isComposing: true, bubbles: true, cancelable: true }));
    input.setRangeText(composed, input.selectionStart ?? 0, input.selectionEnd ?? 0, "end");
    input.dispatchEvent(new InputEvent("input", { data: composed, inputType: "insertCompositionText", bubbles: true }));
    input.dispatchEvent(new CompositionEvent("compositionend", { data: composed, bubbles: true }));
  }, text);
  await page.keyboard.press("Enter");
}

// The registry's suggestion list asks of every key before the field does: both get one answer.
test("the IME's commit Enter in the link field is the IME's", async ({ page }) => {
  // the Enter that commits IME text in the link field is the IME's, whoever asks; the next one links
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("see docs");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+k");
  const field = page.getByRole("combobox", { name: "Link" });
  await expect(field).toBeFocused();
  await page.keyboard.type("example.com/");
  await compose(page, field, "日本");
  await expect(field).toBeFocused();
  await expect(text.locator("a")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(text.locator("a").last()).toHaveText("docs");
  await expect(text).toBeFocused();
});

test("the IME's commit Enter in an equation field is the IME's", async ({ page }) => {
  // the Enter that commits IME text in an equation's field is the IME's; the next one closes it
  await page.goto("/examples/math/");
  const editor = page.getByLabel("Math demo", { exact: true });
  const equation = editor.locator("[data-node=math-inline]");
  await equation.click();
  const field = page.getByRole("textbox", { name: "Equation (LaTeX)" });
  await expect(field).toBeFocused();
  await compose(page, field, "\\text{日本}");
  await expect(equation).toHaveAttribute("data-editing", "popover");
  await page.keyboard.press("Enter");
  await expect(equation).not.toHaveAttribute("data-editing");
  await expect(equation.locator('[data-slot="math-source"]')).toContainText("日本");
});
