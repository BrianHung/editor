import type { Locator } from "@playwright/test";
import { expect, test } from "./test";
import { germanPhrases } from "../src/pages/examples/phrases/german-phrases";

/** Each translation with its numbers, and its `$n`, as "#". */
const german = new Set(Object.values(germanPhrases).map((text) => text.replace(/\$\d|\d+/g, "#")));

/**
 * A part's words that aren't German: each run of its text (each part of "4 Wörter, 23 Zeichen" or "Umwandeln in: Text"), and
 * each name and placeholder it gives, must be a translation, or a key.
 */
async function untranslated(part: Locator) {
  const runs = await part.evaluate((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    while (walker.nextNode()) found.push(walker.currentNode.textContent ?? "");
    for (const el of [root, ...root.querySelectorAll("*")])
      for (const name of ["aria-label", "placeholder", "aria-placeholder", "data-placeholder"]) {
        const value = el.getAttribute(name);
        if (value) found.push(value);
      }
    return found;
  });
  return runs
    .flatMap((run) => run.split(/, |: /))
    .map((run) => run.trim().replace(/\d+/g, "#"))
    .filter((run) => run.length > 1 && !german.has(run));
}

test("a German phrases record translates a page editor", { tag: "@landing" }, async ({ page }) => {
  // One phrases record in German: the handle, the block menu (its search, rows, keys and counts), its
  // Turn into list, the toolbar over a selection, the @ menu's headings and the comment box read no English.
  await page.goto("/examples/phrases/");
  const text = page.getByLabel("Seitentext");
  await text.locator("p").first().hover();
  await page.getByRole("button", { name: "Blockoptionen" }).click();
  const menu = page.getByRole("menu", { name: "Block" });
  await expect(menu).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Aktionen suchen" })).toHaveAttribute("placeholder", "Aktionen suchen…");
  await expect(menu.getByRole("menuitem", { name: "Duplizieren" })).toBeVisible();
  expect(await untranslated(menu)).toEqual([]);

  await menu.getByRole("menuitem", { name: "Umwandeln in" }).hover();
  const turnInto = page.getByRole("menu", { name: "Umwandeln in" });
  await expect(turnInto.getByRole("menuitemradio", { name: "Überschrift 1", exact: true })).toBeVisible();
  expect(await untranslated(turnInto)).toEqual([]);

  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  // The toolbar over a selection, and its hints.
  const first = text.locator("p").first();
  await first.click();
  await page.keyboard.press("End");
  for (let i = 0; i < 7; i++) await page.keyboard.press("Shift+ArrowLeft");
  const toolbar = page.getByRole("toolbar", { name: "Formatierung" });
  await expect(toolbar).toBeVisible();
  expect(await untranslated(toolbar)).toEqual([]);

  // The comment box, from the toolbar.
  await toolbar.getByRole("button", { name: "Kommentieren" }).click();
  const box = page.locator("[data-slot=comment-popover]");
  await expect(box).toBeVisible();
  expect(await untranslated(box)).toEqual([]);
  await page.keyboard.press("Escape");

  // The @ menu's headings and rows.
  // The empty line under it, by the keys: the toolbar over the selection would take a click.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("@");
  const mentions = page.getByRole("listbox", { name: "Erwähnungen" });
  await expect(mentions).toBeVisible();
  // Its rows are your people, by name; its headings and its own words are the editor's.
  const headings = await mentions.locator("[role=group]").evaluateAll((groups) => groups.map((g) => g.firstElementChild?.textContent ?? ""));
  expect(headings.length).toBeGreaterThan(0);
  expect(headings.filter((heading) => !german.has(heading))).toEqual([]);
});
