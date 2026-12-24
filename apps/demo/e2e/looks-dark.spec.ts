import type { Page } from "@playwright/test";
import { expect, test } from "./test";

/*
 * Each look in a dark shadcn app that declares no `color-scheme`: shadcn's `.dark` on the root is the
 * whole switch. A look's dark values sit under `.dark`, so its page, its text and its menus go dark
 * with it, whatever `color-scheme` says.
 */
const LOOKS = [
  { id: "default", url: "/examples/page-editor/", label: "Page text" },
  ...["Notion", "Linear", "Slack", "Claude", "ChatGPT"].map((name) => ({ id: name.toLowerCase(), url: `/gallery/#${name.toLowerCase()}`, label: `${name} page editor` })),
];

/** The app turned dark by `.dark` alone, with every `color-scheme` the app sets taken away. */
async function darkWithoutScheme(page: Page) {
  await page.evaluate(() => {
    document.documentElement.classList.add("dark");
    const style = document.createElement("style");
    style.textContent = ":root, :root.dark, body { color-scheme: normal !important; }";
    document.head.append(style);
  });
}

/** The relative luminance of what is painted behind `selector` and of its text, each 0 to 1. */
const paint = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((node) => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const rgba = (css: string) => {
      if (!canvas) return [0, 0, 0, 0];
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = "#0000";
      canvas.fillStyle = css;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const luminance = ([r = 0, g = 0, b = 0]: number[]) => {
      const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    let background = [0, 0, 0, 0];
    for (let el: Element | null = node; el && (background[3] ?? 0) < 255; el = el.parentElement) {
      const own = rgba(getComputedStyle(el).backgroundColor);
      if ((own[3] ?? 0) > 0) background = own;
    }
    if ((background[3] ?? 0) === 0) background = rgba(getComputedStyle(document.documentElement).backgroundColor);
    return { background: luminance(background), text: luminance(rgba(getComputedStyle(node).color)) };
  });

for (const look of LOOKS)
  test(`${look.id}: .dark alone darkens the page, its text and its menus`, async ({ page }) => {
    await page.goto(look.url);
    const text = page.getByRole("textbox", { name: look.label, exact: true });
    await expect(text).toBeVisible();
    await darkWithoutScheme(page);

    const body = await paint(page, `[aria-label="${look.label}"] > p`);
    expect(body.background, "the page behind the text is dark").toBeLessThan(0.2);
    expect(body.text, "the text is light").toBeGreaterThan(0.4);

    await text.locator(":scope > p").first().click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");
    const row = page.locator("[role=listbox] [role=option][data-highlighted], [role=listbox] [role=option][aria-selected=true]").first();
    await expect(row).toBeVisible();
    const menu = await paint(page, "[role=listbox]");
    expect(menu.background, "the menu is dark").toBeLessThan(0.2);
    const highlighted = await paint(page, "[role=listbox] [role=option][data-highlighted], [role=listbox] [role=option][aria-selected=true]");
    expect(highlighted.text, "the highlighted row's label is light").toBeGreaterThan(0.4);
  });
