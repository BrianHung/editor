import type { Locator } from "@playwright/test";
import { expect, test } from "../../demo/e2e/test";

// The Collaboration page's examples: what one person types reaches the other with their caret and
// name, and edits made while one is offline merge when it comes back. (editor-components' own e2e
// tests the carets in detail.)

/**
 * Types at the start of an editor's first paragraph. The words never double a letter where they
 * meet the text (as "two" before "one" would): a binding that turns each edit into a text diff can
 * place such a letter on either side, so offline words could interleave.
 */
async function typeAtStart(editor: Locator, text: string) {
  await editor
    .locator("p")
    .first()
    .click({ position: { x: 1, y: 4 } });
  await editor.pressSequentially(text, { delay: 50 });
}

/** An editor's text, without the names on the other person's cursor. */
const textOf = (editor: Locator) =>
  editor.evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement;
    for (const cursor of copy.querySelectorAll("[data-slot=collaborator-caret]")) cursor.remove();
    return copy.textContent;
  });

for (const [index, name] of ["Yjs", "Automerge", "Loro"].entries()) {
  test(`${name}: typing syncs and offline edits merge`, async ({ page }) => {
    // ${name}: typing reaches the other editor, and offline edits merge when it is back
    await page.goto("/docs/collaboration/");
    const preview = page.locator("[data-slot=preview]").nth(index);
    const ada = preview.getByRole("textbox", { name: "Ada's editor" });
    const grace = preview.getByRole("textbox", { name: "Grace's editor" });
    await expect(grace).toContainText("Two editors", { timeout: 15_000 });

    await typeAtStart(ada, "one ");
    await expect.poll(() => textOf(grace)).toContain("one Two editors");
    await expect(grace.locator("[data-slot=collaborator-caret]").filter({ hasText: "Ada" })).toBeVisible();

    const graceOnline = preview.getByRole("switch").nth(1);
    await graceOnline.click();
    await typeAtStart(grace, "six ");
    await typeAtStart(ada, "ten ");
    await expect(ada).not.toContainText("six");
    await graceOnline.click();
    for (const editor of [ada, grace]) {
      await expect(editor).toContainText("six");
      await expect(editor).toContainText("ten");
    }
    await expect.poll(async () => (await textOf(ada)) === (await textOf(grace))).toBe(true);
  });
}
