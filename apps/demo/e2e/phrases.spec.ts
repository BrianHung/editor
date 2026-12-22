import { expect, type Locator, test } from "@playwright/test";
import { germanPhrases } from "../src/pages/examples/phrases/german-phrases";

/** Each translation with its numbers, and its `$n`, as "#". */
const german = new Set(Object.values(germanPhrases).map((text) => text.replace(/\$\d|\d+/g, "#")));

/** A menu's words that aren't German: each run of text (each part of "4 Wörter, 23 Zeichen") must be a translation, or a key. */
async function untranslated(menu: Locator) {
  const runs = await menu.evaluate((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    while (walker.nextNode()) found.push(walker.currentNode.textContent ?? "");
    return found;
  });
  return runs
    .flatMap((run) => run.split(", "))
    .map((run) => run.trim().replace(/\d+/g, "#"))
    .filter((run) => run.length > 1 && !german.has(run));
}

test("a German phrases record translates the block menu", async ({ page }) => {
  // One phrases record in German: the handle, the block menu (its search, rows, keys and counts) and
  // its Turn into list read no English.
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
});
