import { expect, type Page, test } from "@playwright/test";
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

test("openBlockMenu: ⌘/ no longer opens the block's menu, ⌘J does", async ({ page }) => {
  await open(page);
  await page.keyboard.press("ArrowRight");
  const menu = page.getByRole("menu", { name: "Block" });
  await page.keyboard.press("ControlOrMeta+/");
  await expect(menu).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+j");
  await expect(menu).toBeVisible();
});

test("insertMathInline: ⌘⌥E no longer makes an equation, ⌘⇧M does", async ({ page }) => {
  const text = await open(page);
  await page.keyboard.press("ControlOrMeta+Alt+e");
  await expect(text.locator("[data-node=math_inline], .katex")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Shift+m");
  await expect(text.locator("p").last()).not.toHaveText("rebind me");
  await expect(text.locator(".katex").first()).toBeVisible();
});

test("toggleHighlight: ⌘⇧H no longer highlights, ⌘⌥H does", async ({ page }) => {
  const text = await open(page);
  await page.keyboard.press("ControlOrMeta+Shift+h");
  await expect(text.locator("mark")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Alt+h");
  await expect(text.locator("mark")).toHaveText("rebind me");
});

test("focusToolbar rebinds from Alt+F10 to ⌘⇧Y", async ({ page }) => {
  // focusToolbar: Alt+F10 no longer moves into the toolbar, ⌘⇧Y does, and aria-keyshortcuts names it
  const text = await open(page);
  const toolbar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
  await expect(toolbar).toBeVisible();
  await expect(text).toHaveAttribute("aria-keyshortcuts", /^(Meta|Control)\+Shift\+Y$/);
  await page.keyboard.press("Alt+F10");
  await expect(text).toBeFocused();
  await page.keyboard.press("ControlOrMeta+Shift+y");
  await expect(toolbar.getByRole("button").first()).toBeFocused();
});
