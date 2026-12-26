import { expect, test } from "./test";

// The toolbar's menus on the gallery's Notion page. Each test opens the gallery itself, never after
// another page: leaving a page while it still loads a module (the highlighter's, imported lazily)
// aborts the load, which Firefox reports as a warning of the page's own.

test("a toolbar menu returns focus to the text", async ({ page }) => {
  // a toolbar menu gives focus back to the text after a pick and on Escape, however it was opened
  await page.goto("/gallery/#notion");
  const text = page.getByLabel("Notion page editor", { exact: true });
  const line = text.locator(":scope > p").first();
  await line.dblclick({ position: { x: 8, y: 8 } }); // "Type"
  const turnInto = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: /^Turn into/ });
  const heading = page.getByRole("menuitemradio", { name: "Heading 3", exact: true });

  // Opened by the pointer: Escape, and a pick, go back to the text with the selection as it was.
  await turnInto.click();
  await expect(heading).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await turnInto.click();
  await heading.click();
  await expect(text).toBeFocused();
  await expect(text.locator("h3")).toHaveText(/^Type/);
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("Type");

  // Opened by the keys: Escape goes back to its button, as in Notion, then to the text; a pick goes to the text.
  await page.keyboard.press("Alt+F10");
  await expect(turnInto).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heading).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(turnInto).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await page.keyboard.press("Alt+F10");
  await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: "Text", exact: true }).press("Enter");
  await expect(text).toBeFocused();
  await expect(line).toHaveText(/^Type/);
});

test("a toolbar's menu walks by keys; Tab goes on after the text", async ({ page }) => {
  // the arrows, Home and End stay in a menu the toolbar opened; Tab out of a floating toolbar goes back to the text
  await page.goto("/gallery/#notion");
  const text = page.getByLabel("Notion page editor", { exact: true });
  await text
    .locator(":scope > p")
    .first()
    .dblclick({ position: { x: 8, y: 8 } }); // "Type"
  const toolbar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar");
  await page.keyboard.press("Alt+F10");
  await expect(toolbar.getByRole("button", { name: /^Turn into/ })).toBeFocused();
  await page.keyboard.press("Enter");
  const items = page.getByRole("menu", { name: "Turn into" }).getByRole("menuitemradio");
  const focused = () => page.evaluate(() => document.activeElement?.closest("[role^=menuitem]")?.textContent?.trim() ?? null);
  const names = await items.allTextContents();
  const walked: (string | null)[] = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("ArrowDown");
    walked.push(await focused());
  }
  expect(new Set(walked).size).toBe(3);
  expect(walked.every((name) => name !== null)).toBe(true);
  await page.keyboard.press("End");
  await expect.poll(focused).toBe(names.at(-1)?.trim());
  await page.keyboard.press("Home");
  await expect.poll(focused).toBe(names[0]?.trim());
  // Escape goes back to the menu's button, then out of the toolbar to the text.
  await page.keyboard.press("Escape");
  await expect(toolbar.getByRole("button", { name: /^Turn into/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();

  // Shift+Tab goes back to the text; Tab on to the page's next stop after the editor, never to the page itself.
  await page.keyboard.press("Alt+F10");
  await page.keyboard.press("Shift+Tab");
  await expect(text).toBeFocused();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("Type");
  await expect(toolbar).toBeVisible();
  await page.keyboard.press("Alt+F10");
  await page.keyboard.press("Tab");
  // The gallery's next stop after the page is its View Code button.
  await expect(page.locator(":focus")).toHaveAccessibleName("View Code");
});
