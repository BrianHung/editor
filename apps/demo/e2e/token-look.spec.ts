import { readFileSync } from "node:fs";
import { expect, test } from "./test";

/*
 * A look an app writes outside the packages, from variables alone: shadcn's and the tokens tokens.css
 * publishes, on a root of its own, and every part it reaches draws it, the menus portalled out of
 * the text too.
 */
const look = readFileSync(new URL("../src/pages/examples/token-look/look.css", import.meta.url), "utf8");
const published = readFileSync(new URL("../../../packages/react/src/styles/tokens.css", import.meta.url), "utf8");

const SHADCN = /^--(foreground|muted-foreground|primary|border|radius|muted|popover|popover-foreground|accent|accent-foreground|font-sans|font-mono)$/;

test("the token look sets variables alone, on its own root", () => {
  const rules = look.replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]+\{[^}]*\}/g) ?? [];
  // Its light values, and its dark ones under the app's dark root.
  expect(rules.map((rule) => rule.split("{")[0]?.trim())).toEqual([".token-look", ".dark .token-look"]);
  const names = [...look.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((match) => match[1] ?? "");
  expect(names.length).toBeGreaterThan(10);
  for (const name of names) if (!SHADCN.test(name)) expect(published, `${name} is a published token`).toMatch(new RegExp(`(^|\\s)${name}[:\\s]`, "m"));
});

test("a page in the token look draws itself", async ({ page }) => {
  // a page in the token look draws it: its type, its code, and the block menu it opens
  await page.goto("/examples/token-look/");
  const text = page.getByLabel("Page in a token look");
  const style = (selector: string) =>
    text
      .locator(selector)
      .first()
      .evaluate((node) => {
        const s = getComputedStyle(node);
        return { color: s.color, font: s.fontFamily, size: s.fontSize, background: s.backgroundColor, radius: s.borderTopLeftRadius };
      });
  expect(await style(":scope > p")).toMatchObject({ color: "rgb(59, 47, 42)", font: "Georgia, serif", size: "17px" });
  expect(await style("pre")).toMatchObject({ background: "rgb(243, 235, 224)" });

  await text.locator(":scope > p").first().click();
  await page.keyboard.press("ControlOrMeta+/");
  const menu = page.locator("[data-menu=block]");
  await expect(menu).toBeVisible();
  expect(
    await menu.evaluate((node) => {
      const s = getComputedStyle(node);
      return { background: s.backgroundColor, color: s.color, radius: s.borderTopLeftRadius, shadow: s.boxShadow };
    }),
  ).toMatchObject({ background: "rgb(255, 250, 242)", color: "rgb(59, 47, 42)", radius: "2px" });
  await page.keyboard.press("ArrowDown");
  const highlighted = menu.locator("[data-highlighted]").first();
  await expect(highlighted).toHaveCSS("background-color", "rgb(241, 228, 211)");
  await expect(highlighted).toHaveCSS("border-top-left-radius", "0px");
});
