import { expect, type Page, test } from "@playwright/test";

// The gallery's equations card, in the first style.
async function card(page: Page) {
  await page.goto("/gallery/");
  const editor = page.locator('[data-slot="editor-content"][aria-label$="equations"]').first();
  await expect(editor).toBeVisible();
  return editor;
}

// End doesn't move the caret on a Mac; ⌘→ does.
const lineEnd = process.platform === "darwin" ? "Meta+ArrowRight" : "End";

const dialogs = (page: Page) => page.getByRole("dialog", { name: /equation$/ });

test("clicking the block while the inline equation is open closes the inline one", async ({ page }) => {
  const editor = await card(page);
  await editor.locator("[data-math-inline]").click();
  await expect(dialogs(page)).toHaveCount(1);
  await expect(dialogs(page)).toHaveAccessibleName("Inline equation");
  await page.keyboard.type("x");
  await editor.locator("[data-math-block]").click();
  await expect(dialogs(page)).toHaveCount(1);
  await expect(dialogs(page)).toHaveAccessibleName("Block equation");
  await expect(editor.locator("[data-editing]")).toHaveCount(1);
  await expect(editor.locator("[data-math-block]")).toHaveAttribute("data-editing", "");
  // The inline edit was put back, as Escape would.
  await expect(editor.locator("[data-math-inline]")).toHaveAttribute("data-latex", "e^{i\\pi} + 1 = 0");
});

test("inline: click selects all the TeX, typing previews, Enter commits; invalid TeX blocks Enter", async ({ page }) => {
  const editor = await card(page);
  const inline = editor.locator("[data-math-inline]");
  await inline.click();
  const input = page.getByRole("textbox", { name: "Equation (LaTeX)" });
  await expect(input).toBeFocused();
  expect(await input.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd, el.value.length])).toEqual([0, 16, 16]);
  await page.keyboard.type("\\frac{");
  await expect(inline).toHaveAttribute("data-invalid", "");
  await expect(inline).toHaveText("Invalid equation");
  await expect(page.getByRole("button", { name: "Done" })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect(dialogs(page)).toHaveCount(1);
  await page.keyboard.type("1}{2}");
  await expect(inline.locator(".mfrac")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(dialogs(page)).toHaveCount(0);
  await expect(inline).toHaveAttribute("data-latex", "\\frac{1}{2}");
  await expect(editor).toBeFocused();
  // The cursor is after the equation: typing lands there.
  await page.keyboard.type("!");
  await expect(editor.locator("p").first()).toContainText("!.");
});

test.describe("on one line", () => {
  // Wide enough that the sample's first line doesn't wrap before its equation.
  test.use({ viewport: { width: 1600, height: 900 } });
  test("inline: arrow keys go in and out; clicking in the text closes it and leaves the cursor where clicked", async ({ page }) => {
    const editor = await card(page);
    const inline = editor.locator("[data-math-inline]");
    await editor
      .locator("p")
      .first()
      .click({ position: { x: 5, y: 10 } });
    await page.keyboard.press(lineEnd);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(dialogs(page)).toHaveCount(1);
    await expect(inline).toHaveAttribute("data-editing", "");
    await page.keyboard.press("ArrowLeft"); // collapses the selection to the start
    await page.keyboard.press("ArrowLeft"); // leaves
    await expect(dialogs(page)).toHaveCount(0);
    await page.keyboard.type("Q");
    await expect(editor.locator("p").first()).toContainText("TeX: Q");

    await inline.click();
    await expect(dialogs(page)).toHaveCount(1);
    await editor
      .locator("p")
      .first()
      .click({ position: { x: 5, y: 10 } });
    await expect(dialogs(page)).toHaveCount(0);
    await page.keyboard.type("Z");
    await expect(editor.locator("p").first()).toHaveText(/^ZClick an equation/);
  });
});

test("block: Shift-Enter is a new line, Enter commits and leaves it selected, Escape keeps the edit", async ({ page }) => {
  const editor = await card(page);
  const block = editor.locator("[data-math-block]");
  await block.click();
  const input = page.getByRole("textbox", { name: "Equation (LaTeX)" });
  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("+ 1");
  await expect(input).toHaveValue(/\n\+ 1$/);
  await page.keyboard.press("Enter");
  await expect(dialogs(page)).toHaveCount(0);
  await expect(block).toHaveClass(/ProseMirror-selectednode/);
  await page.keyboard.press("Enter");
  await expect(dialogs(page)).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("y");
  await page.keyboard.press("Escape");
  await expect(dialogs(page)).toHaveCount(0);
  await expect(block).toHaveAttribute("data-latex", "y");
});
