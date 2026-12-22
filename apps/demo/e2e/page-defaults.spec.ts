import { expect, type Page, test } from "@playwright/test";
import { focusSettled, lineEnd } from "./keys";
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

test("Escape leaves the toolbar menu, then the toolbar", async ({ page }) => {
  // Escape leaves the toolbar's menu for the text, and the next one closes the toolbar and selects the block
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
  // A solid 3px ring, at most oklab lightness 0.66 (luminance 0.29), so 3:1 on the white page.
  const ring = /oklab\(([\d.]+)[^)]*\) 0px 0px 0px 3px/.exec(await turnInto.evaluate((el) => getComputedStyle(el).boxShadow));
  expect(Number(ring?.[1])).toBeLessThan(0.66);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "Turn into" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toolbar).toHaveCount(0);
  await expect(line).toHaveAttribute("data-block-selected", "");
});

test("the toolbar opens below and right of the selection", async ({ page }) => {
  // the toolbar opens 16px below and right of where the selection ends, not over the line above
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

test("a toolbar row with a side menu opens on hover", async ({ page }) => {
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

test("typing over a selected block does nothing", async ({ page }) => {
  // typing over a selected block does nothing, as in Notion; Backspace still deletes it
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

test("the / menu offers blocks with their Markdown", async ({ page }) => {
  // the / menu offers Notion's blocks with the Markdown that makes each, and closes on no match
  const text = await atEnd(page);
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await page.keyboard.type("/");
  // An option's name is its label, then its description.
  const option = (name: string) => menu.getByRole("option", { name: new RegExp(`^${name} `) });
  for (const name of ["Heading 4", "Toggle list", "Callout", "Video", "Embed"]) await expect(option(name)).toHaveCount(1);
  await expect(option("Heading 1").locator("[data-slot=slash-menu-markdown]")).toHaveText("#");
  await expect(option("Heading 1").locator("[data-slot=slash-menu-markdown]")).toBeVisible();
  await expect(option("To-do list").locator("[data-slot=slash-menu-markdown]")).toHaveText("[]");

  // "No results" for two characters past the last match, then the menu goes and the text stays.
  await page.keyboard.type("h1zz");
  await expect(page.getByText("No results", { exact: true })).toBeVisible();
  await page.keyboard.type("q");
  await expect(menu).toHaveCount(0);
  await expect(text.locator(":scope > p").last()).toHaveText("/h1zzq");
});

test("the handle's + beside an item adds an item", async ({ page }) => {
  // the handle's + beside a list item adds another item below it, with the / menu open
  const text = textOf(page);
  const items = text.locator("li");
  await items.first().hover();
  await page.getByRole("button", { name: "Add a block below" }).click();
  await expect(items).toHaveCount(3);
  await expect(items.nth(1)).toHaveText("/");
  await expect(page.getByRole("listbox", { name: "Blocks" })).toBeVisible();
  await expect(text).toBeFocused();
});

test("@ opens days, people and pages", async ({ page }) => {
  // @ opens days, people and pages in the default page editor, and a pick is a mention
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

test("the toolbar and block menu have Comment actions", async ({ page }) => {
  // the toolbar has Comment, Equation and Clear formatting, and the block menu Copy link and Comment, as Notion's do
  const text = textOf(page);
  const line = await selectWord(page);
  const toolbar = page.locator("[data-slot=bubble-menu]");
  await toolbar.getByRole("button", { name: "Bold" }).click();
  await expect(line.locator("strong")).toHaveText("blocks");
  await toolbar.getByRole("button", { name: "Clear formatting" }).click();
  await expect(line.locator("strong")).toHaveCount(0);
  await expect(toolbar.getByRole("button", { name: "Comment" })).toBeVisible();
  await selectWord(page);
  await toolbar.getByRole("button", { name: "Equation" }).click();
  await expect(line.locator("[data-node=math_inline]")).toHaveCount(1);

  // The block menu, from the handle.
  const heading = text.locator(":scope > h2");
  await heading.hover();
  await page.getByRole("button", { name: "Block options" }).click();
  await expect(page.getByRole("menuitem", { name: /Copy link to block/ })).toBeVisible();
  await page.getByRole("menuitem", { name: /Comment/ }).click();
  await expect(page.getByRole("dialog", { name: "Comment" }).getByRole("textbox")).toBeFocused();
  await page.keyboard.type("Looks good");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot=comment-on]")).toHaveText("Comment on “Launch plan”: Looks good");
});

test("`:` and letters offer emoji", async ({ page }) => {
  const text = textOf(page);
  await text.locator(":scope > p").last().click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.type(" :smi");
  const menu = page.getByRole("listbox", { name: "Emoji" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(text.locator(":scope > p").last()).not.toContainText(":smi");
});

test("the / menu keeps a query with a space", async ({ page }) => {
  // the / menu keeps a query with a space, as Notion's does: `/2 col` offers 2 columns
  const text = await atEnd(page);
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await page.keyboard.type("/2 col");
  await expect(menu.getByRole("option", { name: /^2 columns/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-node=column_list]")).toHaveCount(1);
});

test("Enter in a quote leaves after it", async ({ page }) => {
  // Enter in a quote starts a text block after it; Enter on its empty last line leaves it
  const text = await atEnd(page);
  await page.keyboard.type('" a quote');
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  const quote = text.locator(":scope > blockquote");
  await expect(quote).toHaveText("a quote");
  await expect(quote.locator("+ p")).toHaveText("after");
  // An empty quote: Enter leaves it for a text block.
  await page.keyboard.press("Enter");
  await page.keyboard.type('" ');
  await expect(text.locator(":scope > blockquote")).toHaveCount(2);
  await page.keyboard.press("Enter");
  await page.keyboard.type("plain");
  await expect(text.locator(":scope > blockquote")).toHaveCount(1);
  await expect(text.locator(":scope > p", { hasText: "plain" })).toHaveCount(1);
});

test("a drag or Shift-click across blocks selects them", async ({ page }) => {
  // a drag or a Shift-click from one block into another selects the blocks, as Notion does
  const text = textOf(page);
  const items = text.locator("li");
  const first = (await items.first().boundingBox())!;
  const second = (await items.nth(1).boundingBox())!;
  await page.mouse.move(first.x + 40, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(second.x + 40, second.y + second.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(text.locator("[data-block-selected]")).toHaveText(["Write the announcement", "Record the demo"]);
  await expect(page.locator("[data-slot=bubble-menu]")).toHaveCount(0);

  const line = text.locator(":scope > p").first();
  await line.click();
  await items.first().click({ modifiers: ["Shift"] });
  await expect(text.locator("[data-block-selected]")).toHaveCount(2);
  await expect(text.locator(":scope > [data-block-selected]").first()).toHaveText(/^Type/);
});

test("the handle's menu tints the block it acts on", async ({ page }) => {
  const text = textOf(page);
  const heading = text.locator(":scope > h2");
  await heading.hover();
  await page.getByRole("button", { name: "Block options" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(heading).toHaveAttribute("data-block-selected", "");
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the phone toolbar docks at the foot of the screen", async ({ page }) => {
    // the toolbar is docked at the foot of the screen, fits it, and its buttons can be reached
    const line = await selectWord(page);
    await expect(line).toBeVisible();
    const bar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
    await expect(bar).toBeVisible();
    const box = await positioned(bar);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(box.width).toBeGreaterThan(300);
    // Above the keyboard, where a thumb reaches it, rather than over the text.
    expect(box.y + box.height).toBeGreaterThan(812 - 24);
    expect(box.y + box.height).toBeLessThanOrEqual(812);
    const bold = bar.getByRole("button", { name: "Bold" });
    await bold.scrollIntoViewIfNeeded();
    await bold.click();
    await expect(line.locator("strong")).toHaveText("blocks");
  });
});

test("Comment opens a focused composer", async ({ page }) => {
  // Comment opens a composer with focus, so typing writes the comment and leaves the text
  const line = await selectWord(page);
  await page.locator("[data-slot=bubble-menu]").getByRole("button", { name: "Comment" }).click();
  const composer = page.getByRole("dialog", { name: "Comment" }).getByRole("textbox");
  await expect(composer).toBeFocused();
  await page.keyboard.type("Ship it");
  await expect(line).toHaveText("Type / for blocks, or select text for the toolbar.");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Comment" })).toHaveCount(0);
  await expect(page.locator("[data-slot=comment-on]")).toHaveText("Comment on “blocks”: Ship it");
  // Anchored: the word stays highlighted, and the count says so.
  await expect(line.locator("[data-comment]")).toHaveText("blocks");
  await expect(page.locator("[data-slot=comment-count]")).toHaveText("1 comment");
});

test("⌘⇧M comments on the selection or the block", async ({ page }) => {
  const line = await selectWord(page);
  await page.keyboard.press("ControlOrMeta+Shift+m");
  await expect(page.getByRole("dialog", { name: "Comment" }).getByRole("textbox")).toBeFocused();
  await page.keyboard.type("Ship it");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot=comment-on]")).toHaveText("Comment on “blocks”: Ship it");

  await line.click();
  await page.keyboard.press("ControlOrMeta+Shift+m");
  await page.keyboard.type("All of it");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot=comment-on]")).toHaveText("Comment on “Type / for blocks, or select text for the toolbar.”: All of it");
});

test("the comment box keeps the text shaded", async ({ page }) => {
  // the comment box keeps the text shaded; Escape goes back to the text, a click elsewhere keeps its focus
  await selectWord(page);
  const text = textOf(page);
  const comment = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: "Comment" });
  const box = page.getByRole("dialog", { name: "Comment" });
  await comment.click();
  await expect(box.getByRole("textbox")).toBeFocused();
  await expect(text.locator("[data-inactive-selection]")).toHaveText("blocks");
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await expect(text).toBeFocused();

  await page.evaluate(() => document.body.append(Object.assign(document.createElement("input"), { ariaLabel: "Elsewhere" })));
  await comment.click();
  await expect(box.getByRole("textbox")).toBeFocused();
  const elsewhere = page.getByRole("textbox", { name: "Elsewhere" });
  await elsewhere.click();
  await expect(box).toHaveCount(0);
  await expect(elsewhere).toBeFocused();
  await page.waitForTimeout(100);
  await expect(elsewhere).toBeFocused();
});

test("a / search offers colors and actions too", async ({ page }) => {
  // a / search offers colors and actions too: `/red b` colors the line's background, `/dup` duplicates it
  const text = textOf(page);
  const line = text.locator(":scope > p").first();
  await line.click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.type(" /red b");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu.getByRole("group", { name: "Filtered results" }).getByRole("option").first()).toHaveText(/Red background$/);
  await page.keyboard.press("Enter");
  await expect(line).toHaveText(/the toolbar\.\s*$/);
  await expect(line.locator("[data-background=red]").last()).toContainText("select text for the toolbar.");
  await page.keyboard.type("/dup");
  await page.keyboard.press("Enter");
  await expect(text.locator(":scope > p", { hasText: "Type / for blocks" })).toHaveCount(2);
});

test("Turn into offers a block equation and columns", async ({ page }) => {
  const text = textOf(page);
  const line = text.locator(":scope > p").last();
  await line.click();
  await page.keyboard.type("x^2");
  await line.hover();
  await page.getByRole("button", { name: "Block options" }).click();
  await page.getByRole("menuitem", { name: "Turn into" }).hover();
  await expect(page.getByRole("menuitemradio", { name: "2 columns" })).toBeVisible();
  await page.getByRole("menuitemradio", { name: "Block equation" }).click();
  await expect(text.locator("[data-node=math_block]")).toHaveCount(1);
});

test("resting on a link shows its address", async ({ page }) => {
  const line = await selectWord(page);
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("https://example.com/docs");
  await page.keyboard.press("Enter");
  const link = line.locator("a", { hasText: "blocks" });
  await expect(link).toHaveAttribute("href", "https://example.com/docs");
  await textOf(page).locator(":scope > h2").click();
  const card = page.locator("[data-base-ui-portal]").getByText("https://example.com/docs");
  await link.hover();
  await expect(card).toBeVisible();
  const under = (await link.boundingBox())!;
  expect((await card.boundingBox())!.y).toBeGreaterThan(under.y + under.height);
  await page.mouse.move(under.x, under.y + 200);
  await expect(card).toBeHidden();
});

test("a list item's handle sits before its bullet, not on it", async ({ page }) => {
  const item = textOf(page).locator("li").first();
  await item.locator("p").hover();
  const grip = page.getByRole("button", { name: "Block options" });
  await expect(grip).toBeVisible();
  const list = (await item.locator("xpath=..").boundingBox())!;
  const handle = (await grip.boundingBox())!;
  // The bullet is drawn in the list's padding, before the item's own box.
  expect(handle.x + handle.width).toBeLessThanOrEqual(list.x + 0.5);
});

test("a / search on text offers Turn into", async ({ page }) => {
  // a / search in a line with text offers to turn the line into a kind, keeping its text
  const text = textOf(page);
  const line = text.locator(":scope > p").first();
  await line.click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.type(" /heading 2");
  const turn = page.getByRole("listbox", { name: "Blocks" }).getByRole("option", { name: /^Heading 2 · Turn into/ });
  await expect(turn).toBeVisible();
  await turn.click();
  await expect(text.locator(":scope > h2", { hasText: "select text for the toolbar." })).toHaveCount(1);
  await expect(text.locator(":scope > h2", { hasText: "/heading" })).toHaveCount(0);
});

test("the default page's block spacing and code header", async ({ page }) => {
  // the default page leaves 6px between blocks, and a code block's code starts under its header's row
  const text = textOf(page);
  const [first, second] = [text.locator(":scope > ul > li").first(), text.locator(":scope > ul > li").nth(1)];
  const gap = (await second.boundingBox())!.y - ((await first.boundingBox())!.y + (await first.boundingBox())!.height);
  expect(gap).toBeCloseTo(6, 0);
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("```");
  const code = text.locator("pre").last();
  // 16px of padding, and 14px more for the header's row (6px in, 24px tall), which shows on hover.
  await expect(code).toHaveCSS("padding-top", "30px");
});

test("Shift+Tab on a toggle's bullet lifts it after", async ({ page }) => {
  // Shift+Tab on a bullet inside a toggle takes it out as a bullet, after the toggle, as Notion's does
  const text = textOf(page);
  await text.locator(":scope > p").last().click();
  await focusSettled(page);
  await page.keyboard.type("/toggle list");
  await page.keyboard.press("Enter");
  await page.keyboard.type("tog");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- a");
  await expect(text.locator("[data-node=toggle_list] ul > li")).toHaveText("a");
  await page.keyboard.press("Shift+Tab");
  await expect(text.locator(":scope > [data-node=toggle_list] > li > p")).toHaveText(["tog"]);
  await expect(text.locator(":scope > ul:not([data-node]) > li", { hasText: /^a$/ })).toHaveCount(1);
});

test("Tab on a bullet after a toggle nests it inside", async ({ page }) => {
  // Tab on a bullet right after a toggle nests it in the toggle, as its last block, as Notion's does
  const text = textOf(page);
  await text.locator(":scope > p").last().click();
  await focusSettled(page);
  await page.keyboard.type("/toggle list");
  await page.keyboard.press("Enter");
  await page.keyboard.type("tog");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- a");
  await page.keyboard.press("Shift+Tab");
  await expect(text.locator(":scope > ul:not([data-node]) > li", { hasText: /^a$/ })).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(text.locator("[data-node=toggle_list] ul > li")).toHaveText("a");
  await expect(text.locator(":scope > ul:not([data-node]) > li", { hasText: /^a$/ })).toHaveCount(0);
  await page.keyboard.type("b");
  await expect(text.locator("[data-node=toggle_list] ul > li")).toHaveText("ab");
});

test("in a phone-narrow window the handle stays hidden", async ({ page }) => {
  // in a window as narrow as a phone's, the block handle stays hidden rather than clipped at the edge
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/examples/page-editor/");
  const line = textOf(page).locator(":scope > p").first();
  await line.hover();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(page.locator("[data-slot=block-handle]")).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 720 });
  await line.hover({ position: { x: 10, y: 5 } });
  await expect(page.getByRole("button", { name: "Block options" }).first()).toBeVisible();
});
