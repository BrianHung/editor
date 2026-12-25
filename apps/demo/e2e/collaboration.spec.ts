import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";

// Two editors on one page, each on its own replica, joined by a network in memory: what Grace does
// shows in Ada's editor as a caret with her name, in her color.

const GRACE = "rgb(212, 76, 71)";

function demo(page: Page, binding: string) {
  const section = page.getByRole("region", { name: binding });
  return {
    ada: section.getByRole("textbox", { name: "Ada's editor" }),
    grace: section.getByRole("textbox", { name: "Grace's editor" }),
    graceOnline: section.getByRole("switch").nth(1),
  };
}

/** The caret another person has in an editor, by their name. */
const caretOf = (editor: Locator, name: string) => editor.locator("[data-slot=collaborator-caret]").filter({ hasText: name });

for (const binding of ["Yjs", "Loro", "Automerge"]) {
  // Yjs is the landing gate's collaboration journey; Loro and Automerge run in the release tier.
  test(`${binding}: peers' carets, names and selections show`, { tag: binding === "Yjs" ? "@landing" : [] }, async ({ page }) => {
    // ${binding}: another person's caret and name show where they type, and their selection in their color
    await page.goto("/examples/collaboration/");
    const { ada, grace, graceOnline } = demo(page, binding);
    await expect(grace).toContainText("Two editors", { timeout: 15_000 });

    await grace
      .locator("p")
      .first()
      .click({ position: { x: 1, y: 4 } });
    await grace.pressSequentially("Hi ", { delay: 30 });
    const caret = caretOf(ada, "Grace");
    await expect(caret).toBeVisible();
    await expect(caret).toHaveAttribute("aria-hidden", "true");
    await expect(caret).toHaveCSS("border-inline-start-color", GRACE);
    const label = caret.locator("[data-slot=collaborator-label]");
    await expect(label).toHaveText("Grace");
    await expect(label).toHaveCSS("opacity", "1");
    await expect(label).toHaveCSS("background-color", GRACE);
    // Her caret is after what she typed, and the text reads the same in both, names aside.
    await expect.poll(() => caret.evaluate((el) => el.previousSibling?.textContent ?? el.parentElement?.previousSibling?.textContent)).toContain("Hi ");
    // Ada's own caret isn't drawn in her editor.
    await expect(caretOf(ada, "Ada")).toHaveCount(0);

    // After a few seconds still, the name fades and the caret stays; it shows on hover.
    await expect(caret).toHaveAttribute("data-idle", "", { timeout: 6_000 });
    await expect(label).toHaveCSS("opacity", "0");
    await expect(caret).toBeVisible();
    await caret.hover();
    await expect(label).toHaveCSS("opacity", "1");
    await page.mouse.move(0, 0);
    await expect(label).toHaveCSS("opacity", "0");

    // Typing shows it again, though typing at a caret leaves the binding's cursor where it was.
    await grace.pressSequentially("Yo ", { delay: 30 });
    await expect(caretOf(ada, "Grace")).not.toHaveAttribute("data-idle");
    await expect(caretOf(ada, "Grace").locator("[data-slot=collaborator-label]")).toHaveCSS("opacity", "1");

    // Grace selects a word: it is tinted in her color in Ada's editor.
    await grace.press("Shift+ArrowLeft");
    await grace.press("Shift+ArrowLeft");
    await grace.press("Shift+ArrowLeft");
    const selection = ada.locator("[data-collaborator-selection]");
    await expect(selection).toHaveText("Yo ");
    await expect(selection).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

    // Going offline takes her caret away.
    await graceOnline.click();
    await expect(caretOf(ada, "Grace")).toHaveCount(0);
  });
}

for (const binding of ["Yjs", "Loro", "Automerge"]) {
  // Turning the connection off and on reconfigures the editor, which draws its plugin views anew.
  test(`${binding}: undo works offline and after going back online`, { tag: binding === "Yjs" ? "@landing" : [] }, async ({ page }) => {
    await page.goto("/examples/collaboration/");
    const { ada, grace } = demo(page, binding);
    const adaOnline = page.getByRole("region", { name: binding }).getByRole("switch").first();
    await expect(ada).toContainText("Two editors", { timeout: 15_000 });
    const undoAll = async () => {
      for (let i = 0; i < 3; i++) await page.keyboard.press("ControlOrMeta+z");
    };

    await adaOnline.click();
    await ada.locator("p").last().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" NEWA");
    await expect(ada).toContainText("NEWA");
    await undoAll();
    await expect(ada).not.toContainText("NEWA");

    await adaOnline.click();
    await ada.locator("p").last().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" MORE");
    await expect(grace).toContainText("MORE");
    await undoAll();
    await expect(ada).not.toContainText("MORE");
    await expect(grace).not.toContainText("MORE");
  });
}
