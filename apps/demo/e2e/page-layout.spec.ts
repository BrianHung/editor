import type { Page } from "@playwright/test";
import { expect, test } from "./test";

// The gallery's Notion scene, wide enough for the page's 708px text column and its 96px gutters.
const notion = async (page: Page) => {
  await page.goto("/gallery/#notion");
  return page.getByRole("region", { name: "Notion" }).first();
};

test("a wide table overflows the column and scrolls", async ({ page }) => {
  // a table wider than the text column reaches past it and scrolls sideways, its first column under the text
  const text = (await notion(page)).getByLabel("Page text");
  const paragraph = text.locator(":scope > p").first();
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  const area = text.locator("[data-node=table]").last();
  const table = area.locator("table");
  await expect(table.locator("tr")).toHaveCount(3);

  // Columns are 120px: eleven of them are wider than any page in the scene.
  for (let i = 0; i < 8; i++) {
    await table.locator("tr").first().locator("td").last().hover();
    await page.getByRole("button", { name: "Add a column" }).click();
  }
  await expect(table.locator("tr").first().locator("td")).toHaveCount(11);
  // Adding columns may scroll the area to the new one: start from its left end.
  await area.evaluate((el) => {
    el.scrollLeft = 0;
  });
  const column = (await paragraph.boundingBox())!;
  const before = (await table.boundingBox())!;
  const scroll = (await area.boundingBox())!;
  // The scroll area spans the page past both sides of the text column; the table starts 8px in from it.
  expect(scroll.x).toBeLessThan(column.x - 20);
  expect(scroll.x + scroll.width).toBeGreaterThan(column.x + column.width + 20);
  expect(Math.abs(before.x - (column.x + 8))).toBeLessThan(1);
  expect(before.width).toBeGreaterThan(scroll.width);

  const { scrollWidth, clientWidth } = await area.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
  expect(scrollWidth).toBeGreaterThan(clientWidth);
  await area.evaluate((el) => {
    el.scrollLeft = 200;
  });
  await expect.poll(async () => (await table.boundingBox())!.x).toBeCloseTo(before.x - 200, 0);
});

test("Full width widens text and title in one undo step", async ({ page }) => {
  // Full width in the page menu widens the text column and the title with it, and undoes in one step
  const scene = await notion(page);
  const text = scene.getByLabel("Page text");
  const paragraph = text.locator(":scope > p").first();
  const title = scene.getByRole("heading", { name: "Launch plan", level: 1 });
  await expect.poll(async () => Math.round((await paragraph.boundingBox())!.width)).toBe(708);

  await scene.getByRole("button", { name: "Page settings" }).click();
  const fullWidth = page.getByRole("menuitemcheckbox", { name: "Full width" });
  await expect(fullWidth).toHaveAttribute("aria-checked", "false");
  await fullWidth.click();
  await expect(fullWidth).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(text).toHaveAttribute("data-full-width", "");

  const wide = (await paragraph.boundingBox())!;
  expect(wide.width).toBeGreaterThan(708);
  // The title keeps to the same column: same left edge, same width.
  const heading = (await title.boundingBox())!;
  expect(Math.abs(heading.x - wide.x)).toBeLessThan(1);
  expect(Math.abs(heading.width - wide.width)).toBeLessThan(1);

  await paragraph.click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(text).not.toHaveAttribute("data-full-width");
  expect(Math.round((await paragraph.boundingBox())!.width)).toBe(708);
});

test("cover, icon, typeface and size each undo alone", async ({ page }) => {
  // the header adds a cover and an icon over the title, the page menu sets the typeface and small text, and each undoes in its own step
  const scene = await notion(page);
  const text = scene.getByLabel("Page text");
  const header = scene.locator("[data-slot=page-header]");
  const title = scene.getByRole("heading", { name: "Launch plan", level: 1 });
  const paragraph = text.locator(":scope > p").first();

  // The buttons show while the pointer is on the title.
  await title.hover();
  await header.getByRole("button", { name: "Add cover" }).click();
  await expect(header.locator("img[data-slot=page-cover]")).toBeVisible();
  // The icon sits over the cover's lower edge.
  const cover = (await header.locator("img[data-slot=page-cover]").boundingBox())!;
  const icon = header.getByRole("button", { name: "Change icon" });
  const box = (await icon.boundingBox())!;
  expect(box.y).toBeLessThan(cover.y + cover.height);
  expect(box.y + box.height).toBeGreaterThan(cover.y + cover.height);

  await icon.click();
  await page.getByRole("dialog", { name: "Icon" }).getByRole("button", { name: "Remove" }).click();
  await expect(header.locator("[data-slot=page-icon]")).toHaveCount(0);
  await title.hover();
  await header.getByRole("button", { name: "Add icon" }).click();
  await expect(header.locator("[data-slot=page-icon]")).toHaveCount(1);

  await scene.getByRole("button", { name: "Page settings" }).click();
  await page.getByRole("menuitemradio", { name: "Serif" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Small text" }).click();
  await page.keyboard.press("Escape");
  await expect(text).toHaveAttribute("data-font", "serif");
  await expect(text).toHaveAttribute("data-small-text", "");
  await expect(paragraph).toHaveCSS("font-size", "14px");
  expect(await paragraph.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Georgia");

  // Five changes, five steps back: small text, the typeface, the added icon, the removed one, the cover.
  await paragraph.click();
  const undo = () => page.keyboard.press("ControlOrMeta+z");
  await undo();
  await expect(text).not.toHaveAttribute("data-small-text");
  await expect(text).toHaveAttribute("data-font", "serif");
  await undo();
  await expect(text).not.toHaveAttribute("data-font");
  await undo();
  await expect(header.locator("[data-slot=page-icon]")).toHaveCount(0);
  await undo();
  await expect(header.locator("[data-slot=page-icon]")).toHaveText("🚀");
  await undo();
  await expect(header.locator("[data-slot=page-cover]")).toHaveCount(0);
  await expect(title).toHaveText("Launch plan");
});

test("the home page frames each style flush", async ({ page }) => {
  // the home page shows each style flush in its frame, and the chat apps mid-conversation
  await page.goto("/");
  for (const style of ["Notion", "Linear", "Slack", "Claude", "ChatGPT"]) {
    await page.getByRole("tab", { name: style, exact: true }).click();
    const scene = page.getByRole("region", { name: style });
    await expect(scene).toBeVisible();
    // No inset and no second border: the scene's edges are the frame's, inside its 1px border.
    const [inner, outer] = await scene.evaluate((el) =>
      [el.getBoundingClientRect(), el.parentElement!.closest(".rounded-xl")!.getBoundingClientRect()].map((r) => ({ x: r.x, y: r.y, w: r.width })),
    );
    expect(inner, style).toEqual({ x: outer!.x + 1, y: outer!.y + 1, w: outer!.w - 2 });
    await expect(scene, style).toHaveCSS("border-top-width", "0px");
  }
  // Not the new chat, which is the gallery's.
  await expect(page.getByRole("tab", { name: "New chat" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Claude", exact: true }).click();
  await expect(page.getByRole("region", { name: "Claude" }).getByLabel("Reply")).toBeVisible();
  await page.getByRole("tab", { name: "ChatGPT", exact: true }).click();
  await expect(page.getByRole("region", { name: "ChatGPT" }).getByText("How do I rename a git branch?")).toBeVisible();
});

// The page kept the caret clear of every scrolling element's edges, so in the Gallery the window
// jumped on `/`, on a drag-select, and as a drag started.
test("an embedded page scrolls its own box, never the window", async ({ page }) => {
  // the page's box runs past the bottom of the window; typing to its foot scrolls the box, not the window
  const text = (await notion(page)).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  const scrolled = () =>
    text.evaluate((el) => {
      let box = el.parentElement;
      while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
      if (!box) return null;
      return { window: scrollY, box: box.scrollTop, top: box.getBoundingClientRect().top + scrollY, height: box.clientHeight };
    });
  const first = await scrolled();
  expect(first).not.toBeNull();
  // The box's top at the window's, and its last 60px below the window: the caret, kept 120px
  // clear of the box's foot, stays in sight with no scrolling of the window's own.
  await page.setViewportSize({ width: 1280, height: (first?.height ?? 0) - 60 });
  await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), first?.top ?? 0);
  const before = await scrolled();
  for (let i = 0; i < 12; i++) await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(page.getByRole("listbox", { name: "Blocks" })).toBeVisible();
  const after = await scrolled();
  expect(after?.window).toBe(before?.window);
  expect(after?.box).toBeGreaterThan(before?.box ?? 0);
});
