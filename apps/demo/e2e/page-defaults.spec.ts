import { expect, type Page, test } from "@playwright/test";
import { positioned } from "./position";

// The default page editor behaves as Notion's page does; its look stays the neutral one.

test.beforeEach(async ({ page }) => {
  await page.goto("/examples/page-editor/");
});

const textOf = (page: Page) => page.getByLabel("Page text", { exact: true });

/** Select a word of the page's first paragraph, with the pointer: "blocks". */
async function selectWord(page: Page) {
  const line = textOf(page).locator(":scope > p").first();
  // The word's own box: the paragraph's middle is another word.
  const word = await line.evaluate((p) => {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent?.indexOf("blocks") ?? -1;
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + "blocks".length);
      const { x, y, width, height } = range.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }
    throw new Error("No “blocks” in the first paragraph");
  });
  await page.mouse.dblclick(word.x, word.y);
  return line;
}

test("Escape leaves the toolbar's menu for the text, and the next one closes the toolbar and selects the block", async ({ page }) => {
  const text = textOf(page);
  const line = await selectWord(page);
  const toolbar = page.locator("[data-slot=bubble-menu]");
  const turnInto = toolbar.getByRole("button", { name: /^Turn into/ });

  // Opened by the pointer.
  await turnInto.click();
  await expect(page.getByRole("menu", { name: "Turn into" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu", { name: "Turn into" })).toHaveCount(0);
  await expect(text).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toolbar).toHaveCount(0);
  await expect(line).toHaveAttribute("data-block-selected", "");

  // Opened by the keys: the same two presses.
  await selectWord(page);
  await page.keyboard.press("Alt+F10");
  await expect(turnInto).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "Turn into" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toolbar).toHaveCount(0);
  await expect(line).toHaveAttribute("data-block-selected", "");
});

test("the toolbar opens 16px below and right of where the selection ends, not over the line above", async ({ page }) => {
  await selectWord(page);
  const toolbar = page.locator("[data-slot=bubble-menu]");
  await expect(toolbar).toBeVisible();
  const end = await page.evaluate(() => {
    const rects = getSelection()?.getRangeAt(0).getClientRects() ?? [];
    const last = rects[rects.length - 1];
    return { right: last?.right ?? 0, bottom: last?.bottom ?? 0 };
  });
  const box = await positioned(toolbar);
  // The line's box and the selected text's differ by a pixel or two of leading.
  expect(Math.abs(box.x - (end.right + 16))).toBeLessThan(3);
  expect(Math.abs(box.y - (end.bottom + 16))).toBeLessThan(3);
});

test("a toolbar row whose menu opens beside it opens on hover, as a submenu does", async ({ page }) => {
  // Notion's toolbar, whose Turn into is a row opening its menu beside it.
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const line = text.locator(":scope > p").first();
  const headings = await text.locator("h2").count();
  await line.dblclick({ position: { x: 8, y: 8 } }); // Its first word.
  const turnInto = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: /^Turn into/ });
  await turnInto.hover();
  const heading = page.getByRole("menuitemradio", { name: "Heading 2", exact: true });
  await expect(heading).toBeVisible();
  // Beside the row, not under it.
  const row = await positioned(turnInto);
  expect((await positioned(heading)).x).toBeGreaterThan(row.x + row.width - 1);
  await heading.click();
  await expect(text.locator("h2")).toHaveCount(headings + 1);
});

test("typing over a selected block does nothing, as in Notion; Backspace still deletes it", async ({ page }) => {
  const text = textOf(page);
  const line = text.locator(":scope > p").first();
  await line.getByText("blocks").click();
  await page.keyboard.press("Escape");
  await expect(line).toHaveAttribute("data-block-selected", "");
  await page.keyboard.type("[[x");
  await expect(line).toHaveText("Type / for blocks, or select text for the toolbar.");
  await expect(line).toHaveAttribute("data-block-selected", "");
  await page.keyboard.press("Backspace");
  await expect(text.getByText("select text for the toolbar")).toHaveCount(0);
});

/** Put the cursor on the page's empty last line. */
async function atEnd(page: Page) {
  const text = textOf(page);
  await text.locator(":scope > p").last().click();
  return text;
}

test("the / menu offers Notion's blocks with the Markdown that makes each, and closes on no match", async ({ page }) => {
  const text = await atEnd(page);
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await page.keyboard.type("/");
  // An option's name is its label, then its description.
  const option = (name: string) => menu.getByRole("option", { name: new RegExp(`^${name} `) });
  for (const name of ["Heading 4", "Toggle list", "Callout", "Video", "Embed"]) await expect(option(name)).toHaveCount(1);
  await expect(option("Heading 1").locator("[data-slot=markdown]")).toHaveText("#");
  await expect(option("Heading 1").locator("[data-slot=markdown]")).toBeVisible();
  await expect(option("To-do list").locator("[data-slot=markdown]")).toHaveText("[]");

  // "No results" for two characters past the last match, then the menu goes and the text stays.
  await page.keyboard.type("h1zz");
  await expect(page.getByText("No results", { exact: true })).toBeVisible();
  await page.keyboard.type("q");
  await expect(menu).toHaveCount(0);
  await expect(text.locator(":scope > p").last()).toHaveText("/h1zzq");
});

test("the handle's + beside a list item adds another item below it, with the / menu open", async ({ page }) => {
  const text = textOf(page);
  const items = text.locator("li");
  await items.first().hover();
  await page.getByRole("button", { name: "Add a block below" }).click();
  await expect(items).toHaveCount(3);
  await expect(items.nth(1)).toHaveText("/");
  await expect(page.getByRole("listbox", { name: "Blocks" })).toBeVisible();
  await expect(text).toBeFocused();
});

test("@ opens days, people and pages in the default page editor, and a pick is a mention", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("@");
  const menu = page.getByRole("listbox", { name: "Mentions" });
  await expect(menu.getByRole("group")).toHaveCount(3);
  await expect(menu.getByRole("group", { name: "Date" })).toBeVisible();
  await expect(menu.getByRole("group", { name: "People" }).getByRole("option")).toHaveText([/Ada Lovelace/, /Grace Hopper/]);
  await page.keyboard.type("road");
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-node=mention][data-kind=page]")).toHaveText("🗺️Roadmap");
});

test("the toolbar has Comment, Equation and Clear formatting, and the block menu Copy link and Comment, as Notion's do", async ({ page }) => {
  const text = textOf(page);
  const line = await selectWord(page);
  const toolbar = page.locator("[data-slot=bubble-menu]");
  await toolbar.getByRole("button", { name: "Bold" }).click();
  await expect(line.locator("strong")).toHaveText("blocks");
  await toolbar.getByRole("button", { name: "Clear formatting" }).click();
  await expect(line.locator("strong")).toHaveCount(0);
  await toolbar.getByRole("button", { name: "Comment" }).click();
  await expect(page.locator("[data-slot=comment-on]")).toHaveText("Comment on “blocks”");
  await selectWord(page);
  await toolbar.getByRole("button", { name: "Equation" }).click();
  await expect(line.locator("[data-node=math_inline]")).toHaveCount(1);

  // The block menu, from the handle.
  const heading = text.locator(":scope > h2");
  await heading.hover();
  await page.getByRole("button", { name: "Block options" }).click();
  await expect(page.getByRole("menuitem", { name: /Copy link to block/ })).toBeVisible();
  await page.getByRole("menuitem", { name: /Comment/ }).click();
  await expect(page.locator("[data-slot=comment-on]")).toHaveText("Comment on “Launch plan”");
});

test("`:` and a few letters offer emoji, as Notion's page does: Enter puts one in", async ({ page }) => {
  const text = textOf(page);
  await text.locator(":scope > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" :smi");
  const menu = page.getByRole("listbox", { name: "Emoji" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(text.locator(":scope > p").last()).not.toContainText(":smi");
});
