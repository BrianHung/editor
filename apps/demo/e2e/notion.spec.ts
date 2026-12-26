import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { focusSettled, lineEnd, lineStart, selectToLineStart } from "./keys";
import { visibleShadows } from "./measured";
import { positioned, toMiddle } from "./position";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

/** The cursor on the Notion page's last line, which the demo leaves empty. */
async function atEnd(page: Page) {
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  return text;
}

test("`> ` makes a toggle; its arrow folds", { tag: "@landing" }, async ({ page }) => {
  // `> ` makes a toggle: Enter goes inside, a click on the arrow folds it and keeps the cursor in the text
  const text = await atEnd(page);
  await page.keyboard.type("> Details");
  await page.keyboard.press("Enter");
  await page.keyboard.type("hidden");
  const item = text.locator('[data-list-kind="toggle"]');
  const arrow = item.getByRole("button", { name: "Contents" });
  await expect(arrow).toHaveAttribute("aria-expanded", "true");
  await expect(item.locator("p").last()).toHaveText("hidden");
  const box = (await item.boundingBox())!;
  // The arrow sits in the item's indent, left of its text.
  await page.mouse.click(box.x + 12, box.y + 20);
  await expect(arrow).toHaveAttribute("aria-expanded", "false");
  await expect(item.locator("p").last()).toBeHidden();
  await expect(text).toBeFocused();
});

test("Shift+Tab lifts a toggle's first block to the page", async ({ page }) => {
  // Shift+Tab on a toggle's first block takes it out flush with the page, the blocks after it under it, as Notion's
  const text = await atEnd(page);
  await page.keyboard.type("> tog");
  await page.keyboard.press("Enter");
  await page.keyboard.type("inside");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Shift+Tab");
  const plain = text.locator('[data-list-kind="plain"]');
  await expect(plain.locator("p")).toHaveText(["inside", "after"]);
  const x = async (line: string) =>
    (await text
      .locator("p", { hasText: new RegExp(`^${line}`) })
      .last()
      .boundingBox())!.x;
  // No marker, so no marker's column: the line where the page's text is, what it took in by a toggle's text.
  expect(await x("inside")).toBeCloseTo(await x("Launch when"), 0);
  expect(await x("after")).toBeCloseTo(await x("tog"), 0);
});

test("browser-written text reaches the page and its Markdown", async ({ page }) => {
  // text the browser writes itself, as execCommand, autofill and some input methods do, reaches the page, and Space after it runs its Markdown
  const text = await atEnd(page);
  for (const [trigger, made] of [
    ["-", "ul, [data-list-kind=bullet]"],
    [">", '[data-list-kind="toggle"]'],
  ] as const) {
    await text.evaluate((_, typed) => document.execCommand("insertText", false, typed), trigger);
    await page.keyboard.press("Space");
    await page.keyboard.type("made");
    await expect(text.locator(made).last()).toContainText("made");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
  }
  await expect(page.getByText("This sample stopped working")).toHaveCount(0);
});

test("⌘E codes bold italic text, keeping the marks", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("both");
  await page.keyboard.press(selectToLineStart);
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.press("ControlOrMeta+i");
  await page.keyboard.press("ControlOrMeta+e");
  const code = text.locator("p").last().locator("code");
  await expect(code).toHaveText("both");
  await expect(code.locator("xpath=ancestor::strong")).toHaveCount(1);
  await expect(code.locator("xpath=ancestor::em")).toHaveCount(1);
});

test("Enter at a folded toggle's end adds a folded toggle", async ({ page }) => {
  // Enter at the end of a folded toggle starts another toggle after it, folded too, as Notion's
  const text = await atEnd(page);
  await page.keyboard.type("> Details");
  await page.keyboard.press("Enter");
  await page.keyboard.type("hidden");
  const toggles = text.locator('[data-list-kind="toggle"]');
  await toggles.first().getByRole("button", { name: "Contents" }).click();
  await expect(toggles.first().getByRole("button", { name: "Contents" })).toHaveAttribute("aria-expanded", "false");
  await toggles.first().locator("p").first().click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.type("More");
  await expect(toggles).toHaveCount(2);
  await expect(toggles.nth(1).locator("p").first()).toHaveText("More");
  await expect(toggles.nth(1).getByRole("button", { name: "Contents" })).toHaveAttribute("aria-expanded", "false");
  await expect(toggles.nth(1).locator("[data-slot=toggle-placeholder]")).toHaveCount(0);
});

test("Enter over a folded title's selection keeps the fold", async ({ page }) => {
  // Enter over selected text in a folded toggle's title replaces it and keeps the body folded under the title
  const text = await atEnd(page);
  await page.keyboard.type("> Details");
  await page.keyboard.press("Enter");
  await page.keyboard.type("hidden");
  const toggles = text.locator('[data-list-kind="toggle"]');
  const arrow = toggles.first().getByRole("button", { name: "Contents" });
  await arrow.click();
  await toggles.first().locator("p").first().click();
  await focusSettled(page);
  // "ails", to the title's end, then "De", from its start.
  await page.keyboard.press(lineEnd);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(toggles.first().locator("p").first()).toHaveText("Det");
  await expect(arrow).toHaveAttribute("aria-expanded", "false");
  await expect(text.getByText("hidden")).toBeHidden();
  await toggles.first().locator("p").first().click();
  await focusSettled(page);
  await page.keyboard.press(lineStart);
  for (let i = 0; i < 2; i++) await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Enter");
  await expect(text.locator('[data-list-kind="toggle"][data-folded]').locator("p").first()).toHaveText("t");
  await expect(text.getByText("hidden")).toBeHidden();
});

test("`## ` then `> ` makes a toggle heading", async ({ page }) => {
  // `## ` then `> ` makes a toggle heading: its arrow is centered on the heading's line, just before the text
  const text = await atEnd(page);
  await page.keyboard.type("## ");
  await page.keyboard.type("> Plan");
  const toggle = text.locator("[data-node=toggle-heading]");
  const heading = toggle.locator("h2");
  const arrow = toggle.getByRole("button", { name: "Contents" });
  await expect(toggle.locator("[data-slot=toggle-placeholder]")).toBeVisible();
  const h = (await heading.boundingBox())!;
  const a = (await arrow.boundingBox())!;
  expect(a.width).toBe(24);
  expect(Math.abs(a.x + a.width - h.x)).toBeLessThanOrEqual(1);
  // 31.2px line under 28px of space; the 24px button in its middle.
  const line = h.y + Number.parseFloat(await heading.evaluate((e) => getComputedStyle(e).paddingTop));
  expect(Math.abs(a.y + a.height / 2 - (line + 15.6))).toBeLessThanOrEqual(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("step");
  await expect(toggle.locator("p")).toHaveText("step");
  await arrow.click();
  await expect(arrow).toHaveAttribute("aria-expanded", "false");
  await expect(toggle.locator("p")).toBeHidden();
});

test("the `/` menu has toggles and callout", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("/call");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu.getByRole("option")).toHaveText([/Callout/]);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Heads up");
  await expect(text.locator("[data-node=callout]")).toHaveText(/Heads up/);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/toggle");
  await expect(menu.getByRole("option")).toHaveText([/Toggle list/, /Toggle heading 1/, /Toggle heading 2/, /Toggle heading 3/, /Toggle heading 4/]);
});

test("a `/` row fits its description under the Markdown", async ({ page }) => {
  // the Markdown hint sits on the label's line, so the longest description runs the row's width beneath it
  await page.goto("/gallery/#notion");
  const text = page.getByLabel("Notion page editor");
  await text.locator(":scope > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/toggle");
  const descriptions = page.getByRole("listbox", { name: "Blocks" }).locator("[data-slot=slash-menu-description]");
  await expect(descriptions).toHaveCount(5);
  expect(await descriptions.evaluateAll((all) => all.filter((d) => d.scrollWidth > d.clientWidth).map((d) => d.textContent))).toEqual([]);
});

test("a `/` search ranks blocks and actions together", async ({ page }) => {
  // a `/` search ranks the blocks and actions together, best match first, under Filtered results
  await atEnd(page);
  await page.keyboard.type("/red");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu.getByRole("option").first()).toHaveText(/Red text/);
  await expect(menu.getByRole("option").nth(1)).toHaveText(/Red background/);
  await expect(menu.getByRole("group").first()).toHaveAccessibleName("Filtered results");
});

test("the `/` menu ends with Close menu", async ({ page }) => {
  // the `/` menu ends with Close menu: ↑ from the first row lands on it, and alone it lasts three characters past a match
  await atEnd(page);
  await page.keyboard.type("/");
  const close = page.getByRole("option", { name: /Close menu/ });
  await page.keyboard.press("ArrowUp");
  await expect(close).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(close).toBeVisible();
  await page.keyboard.type("headzzz");
  await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option")).toHaveCount(0);
  await expect(close).toHaveAttribute("aria-selected", "true");
  await page.keyboard.type("z");
  await expect(close).toBeHidden();
});

test("a quote is one block for Shift+Enter and Enter", async ({ page }) => {
  // a quote is one block: Shift+Enter breaks its line, Enter starts a text block after it
  const text = await atEnd(page);
  await page.keyboard.type('" first');
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("second");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  const quote = text.locator("blockquote").last();
  await expect(quote.locator("p")).toHaveCount(1);
  await expect(quote.locator("br:not(.ProseMirror-trailingBreak)")).toHaveCount(1);
  await expect(text.locator(":scope > p").last()).toHaveText("after");
});

test("the selection panel opens after the selection's end", async ({ page }) => {
  // the selection's panel opens 16px after where the selection ends, Turn into over the formatting grid, Comment under it
  const text = await atEnd(page);
  await toMiddle(text.locator("p").last());
  await page.keyboard.type("select the end");
  await expect(text.locator("p").last()).toHaveText("select the end");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowLeft");
  const bar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
  await expect(bar).toBeVisible();
  const labels = await bar.getByRole("button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(labels).toEqual([
    "Turn into: Text",
    "Color",
    "Bold",
    "Italic",
    "Underline",
    "Clear formatting",
    "Link",
    "Strikethrough",
    "Code",
    "Equation",
    "More formatting",
    "Comment",
    "Add reaction",
    "Suggest edits",
  ]);
  // Notion's panel names a paragraph "Normal Text"; its menu calls the same block "Text"
  await expect(bar.getByRole("button", { name: "Turn into: Text" })).toHaveText("Normal Text");
  const end = await page.evaluate(() => {
    const r = getSelection()!.getRangeAt(0).getBoundingClientRect();
    return { right: r.right, bottom: r.bottom };
  });
  const box = await positioned(bar);
  expect(box.x - end.right).toBeCloseTo(16, 0);
  expect(box.y - end.bottom).toBeCloseTo(16, 0);
  // A panel runs down: ↓ goes to the next row, and → opens Turn into
  await expect(bar).toHaveAttribute("aria-orientation", "vertical");
  await page.keyboard.press("Alt+F10");
  await page.keyboard.press("ArrowDown");
  await expect(bar.getByRole("button", { name: "Color" })).toBeFocused();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("menuitemradio", { name: /^Text/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(bar.getByRole("button", { name: "Turn into: Text" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  // "More" holds the marks the grid has no room for.
  await bar.getByRole("button", { name: "More formatting" }).click();
  await page.getByRole("menuitem", { name: /^Superscript/ }).click();
  await expect(text.locator("p").last().locator("sup")).toHaveText("end");
});

test.describe("motion", () => {
  test.use({ reducedMotion: "no-preference" });

  /** How the popup around `el` comes in: `0.2s ease 0s`. */
  const transition = (el: Element) => {
    const s = getComputedStyle(el.closest("[role=presentation]")!);
    return `${s.transitionDuration} ${s.transitionTimingFunction} ${s.transitionDelay}`;
  };

  test("the / and @ menus stop at 40% of the window", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 857 });
    await atEnd(page);
    for (const [trigger, name] of [
      ["/", "Blocks"],
      ["@", "Mentions"],
    ] as const) {
      await page.keyboard.type(trigger);
      const menu = page.getByRole("listbox", { name });
      await expect(menu).toBeVisible();
      const card = menu.locator("xpath=ancestor-or-self::*[@data-menu][1]");
      await expect.poll(async () => (await card.boundingBox())?.height).toBeLessThanOrEqual(343);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Backspace");
    }
  });

  test("menu fade timings and keyed row rings", async ({ page }) => {
    // a menu typed open is there at once; keys ring their row; the selection's panel fades in 30ms late; ⌘/ fades the block menu in
    const text = await atEnd(page);
    await page.keyboard.type("/");
    const menu = page.getByRole("listbox", { name: "Blocks" });
    await expect(menu).toBeVisible();
    await expect.poll(() => menu.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
    const row = menu.locator("[data-highlighted]");
    await expect.poll(() => visibleShadows(row)).toEqual([]);
    await page.keyboard.press("ArrowDown");
    await expect(row).toHaveCSS("box-shadow", /rgb\(35, 131, 226\) 0px 0px 0px 4px/);
    // The pointer's row has the hover's fill, not the keys' ring.
    await menu.getByRole("option").nth(3).hover();
    await expect(menu.getByRole("option").nth(3)).toHaveAttribute("data-highlighted");
    await expect.poll(() => visibleShadows(menu.getByRole("option").nth(3))).toEqual([]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Backspace");
    // An arrow in the text with no list open rings nothing in the next one.
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.type("/");
    await expect.poll(() => visibleShadows(row)).toEqual([]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Backspace");

    await page.keyboard.type("select the end");
    for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowLeft");
    const bar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
    await expect(bar).toBeVisible();
    await expect.poll(() => bar.evaluate(transition)).toBe("0.1s ease 0.03s");
    await expect(text).toBeFocused();
    // ⌘/ fades the block menu in over 200ms without growing, as Notion's does.
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ControlOrMeta+/");
    const blockMenu = page.locator("[data-slot=block-handle-menu-content]");
    await expect(blockMenu).toBeVisible();
    await expect.poll(() => blockMenu.evaluate((el) => getComputedStyle(el).transition)).toBe("opacity 0.2s");
  });

  test("the handle hides while text is keyboard-selected", async ({ page }) => {
    // the handle steps aside while text is selected with the keys, under the toolbar, whose Clear formatting is on, and comes back at a cursor
    const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
    const blocks = text.locator(":scope > :not([data-node=title])");
    const handle = page.locator("[data-slot=block-handle]");
    await blocks.nth(0).click();
    await blocks.nth(0).hover();
    await expect(handle).toBeVisible();
    for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowLeft");
    const bar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
    await expect(bar).toBeVisible();
    // Clear formatting is on with nothing to clear, as Notion's.
    await expect(bar.getByRole("button", { name: "Clear formatting" })).not.toHaveAttribute("aria-disabled");
    await blocks.nth(0).hover({ position: { x: 4, y: 4 } });
    await expect(handle).toBeHidden();
    await page.keyboard.press("ArrowRight");
    await blocks.nth(0).hover();
    await expect(handle).toBeVisible();
  });

  test("the handle crossfades to the next block", async ({ page }) => {
    // the handle on the last block fades out where it was while the next block's fades in, no gap between; its menu grows from its middle
    const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
    // The title has no handle: the blocks are after it.
    const blocks = text.locator(":scope > :not([data-node=title])");
    const handle = page.locator("[data-slot=block-handle]:not([data-leaving])");
    await blocks.nth(0).hover();
    await expect(handle).toHaveCSS("opacity", "1");
    const first = (await handle.boundingBox())!.y;
    await blocks.nth(1).hover();
    // Both at once: the old one leaving at the first block, the new one at the next.
    const leaving = page.locator("[data-slot=block-handle][data-leaving]");
    await expect(leaving).toHaveCount(1);
    expect(Math.round((await leaving.boundingBox())!.y)).toBe(Math.round(first));
    await expect.poll(async () => (await handle.boundingBox())!.y).toBeGreaterThan(first);
    await expect(leaving).toHaveCount(0);
    await expect(handle).toHaveCSS("opacity", "1");

    await page.getByRole("button", { name: "Block options" }).click();
    const menu = page.locator("[data-menu=block]");
    await expect(menu).toBeVisible();
    const origin = await menu.evaluate((el: HTMLElement) => [getComputedStyle(el).transformOrigin, `${el.offsetWidth / 2}px ${el.offsetHeight / 2}px`]);
    expect(origin[0]).toBe(origin[1]);
    // Clicked open it fades and grows over 200ms; opened by ⌘/ it only fades.
    await expect(menu).toHaveCSS("transition-duration", "0.2s");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await text.focus();
    await page.keyboard.press("ControlOrMeta+/");
    await expect(menu).toBeVisible();
    await expect(menu).toHaveCSS("transition-property", "opacity");
  });
});

/** A click 24px below `block`, in the room the page leaves under its last block. */
async function clickBelow(page: Page, block: import("@playwright/test").Locator) {
  await block.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const box = (await block.boundingBox())!;
  await page.mouse.click(box.x + 40, box.y + box.height + 24);
}

test("Enter at a toggle heading's title end, open or folded", async ({ page }) => {
  // Enter at the end of a toggle heading's title starts the first block inside it when open, a text block after it when folded
  const text = await atEnd(page);
  await page.keyboard.type("## ");
  await page.keyboard.type("> Plan");
  const toggle = text.locator("[data-node=toggle-heading]");
  await page.keyboard.press("Enter");
  await page.keyboard.type("inside");
  await expect(toggle.locator("p")).toHaveText("inside");
  await toggle.locator("h2").click();
  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Meta+Enter");
  await expect(toggle.getByRole("button", { name: "Contents" })).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  await expect(text.locator(":scope > p").last()).toHaveText("after");
  await expect(toggle.locator("p")).toHaveText("inside");
});

test("a click below the last block adds a text block", async ({ page }) => {
  // a click below the last block starts a text block after it: after a toggle heading, and after a code block
  const text = await atEnd(page);
  await page.keyboard.type("## ");
  await page.keyboard.type("> Plan");
  await page.keyboard.press("Enter");
  await page.keyboard.type("inside");
  const toggle = text.locator("[data-node=toggle-heading]");
  await expect(text.locator(":scope > *").last()).toHaveAttribute("data-node", "toggle-heading");
  await clickBelow(page, toggle);
  await page.keyboard.type("after the toggle");
  await expect(text.locator(":scope > p").last()).toHaveText("after the toggle");
  await expect(toggle.locator("p")).toHaveText("inside");

  await page.keyboard.press("Enter");
  await page.keyboard.type("```");
  const code = text.locator(":scope > pre");
  await expect(text.locator(":scope > *").last()).toHaveJSProperty("tagName", "PRE");
  await clickBelow(page, code);
  await page.keyboard.type("after the code");
  await expect(text.locator(":scope > p").last()).toHaveText("after the code");
  // A click below an empty last line goes to it rather than adding another.
  await page.keyboard.press("Enter");
  const count = await text.locator(":scope > p").count();
  await clickBelow(page, text.locator(":scope > p").last());
  await expect(text.locator(":scope > p")).toHaveCount(count);
});

test("↓ past a final image shows a gap cursor", async ({ page }) => {
  // past an image that ends the page, ↓ shows a gap cursor in the text's color, and typing there starts a text block
  const text = await atEnd(page);
  await page.keyboard.type("/image");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  // Backspace on the empty line after it removes the line and selects the image: the page ends with it.
  // From the image, which the menu leaves selected, ↓ takes the caret to that line.
  await expect(text.locator("figure").last()).toHaveClass(/ProseMirror-selectednode/);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Backspace");
  await expect(text.locator(":scope > *").last()).toHaveClass(/ProseMirror-selectednode/);
  await page.keyboard.press("ArrowDown");
  const gap = text.locator("[data-slot=gap-cursor]");
  // Drawn while the text has focus: a line with no box of its own, so its display says it shows.
  await expect(gap).toHaveCSS("display", "block");
  // Read from the text, as the view redraws its widget on any update and a held node can be a detached one.
  const [line, color] = await text.evaluate((root) => {
    const el = root.querySelector("[data-slot=gap-cursor]")!;
    return [getComputedStyle(el).borderTopColor, getComputedStyle(root).color];
  });
  expect(line).toBe(color);
  await page.keyboard.type("next");
  await expect(gap).toHaveCount(0);
  await expect(text.locator(":scope > *").last()).toHaveText("next");
  await expect(text.locator(":scope > p").last().locator("xpath=preceding-sibling::*[1]")).toHaveJSProperty("tagName", "FIGURE");
});

test("a sent comment keeps its thread in the margin", { tag: "@landing" }, async ({ page }) => {
  // a comment sent keeps its thread: a count in the margin, and a click on its text opens it, with a box to reply
  const scene = page.getByRole("region", { name: "Notion" });
  const text = await atEnd(page);
  await page.keyboard.type("worth a word");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+Shift+m");
  // A comment counts in the margin once it is posted, not while it is written.
  const margin = scene.getByRole("group", { name: "Comments in the margin" });
  const count = margin.getByRole("button", { name: "1 comment" });
  // The box lines up with the text column, not with where the selection starts.
  const box = (await positioned(page.locator("[data-slot=comment-popover]")))!;
  const column = (await text.locator("p", { hasText: "worth a word" }).boundingBox())!;
  expect(box.x).toBeCloseTo(column.x, 0);
  await page.keyboard.type("Which word?");
  await expect(count).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(count).toBeVisible();
  // Posted, the selection ends at the text, so the toolbar over it doesn't come back.
  await expect(text).toBeFocused();
  expect(await page.evaluate(() => getSelection()?.isCollapsed)).toBe(true);
  await expect(page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" })).toBeHidden();
  // Beside its block, past the text's column, centred on its one line, as Notion's.
  const [line, marker] = [(await text.locator("p", { hasText: "worth a word" }).boundingBox())!, (await count.boundingBox())!];
  expect(Math.abs(marker.y + marker.height / 2 - (line.y + line.height / 2))).toBeLessThanOrEqual(1);
  expect(marker.x).toBeGreaterThanOrEqual(line.x + line.width);

  await text.locator("[data-comment]").click();
  const thread = page.getByRole("dialog", { name: "Comments" });
  await expect(thread.getByRole("article")).toHaveText([/Which word\?/]);
  await expect(text).toBeFocused();
  await thread.getByRole("textbox").click();
  await page.keyboard.type("This one");
  await page.keyboard.press("Enter");
  await expect(thread.getByRole("article")).toHaveText([/Which word\?/, /This one/]);
  await expect(margin.getByRole("button", { name: "2 comments" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(thread).toBeHidden();

  // The count opens the thread too.
  await margin.getByRole("button", { name: "2 comments" }).click();
  await expect(thread).toBeVisible();
});

test("Escape out of any popup gives the text its focus back", async ({ page }) => {
  // Escape from the toolbar, the link box, a thread's reply box, the block menu and the / menu leaves focus in the text
  const text = await atEnd(page);
  const back = async (what: string) => {
    await page.keyboard.press("Escape");
    await expect(text, what).toBeFocused();
  };
  await page.keyboard.type("worth a word");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Alt+F10");
  await expect(page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" }).getByRole("button").first()).toBeFocused();
  await back("the toolbar");

  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("combobox", { name: "Link" })).toBeFocused();
  await back("the link box");

  await page.keyboard.press("ControlOrMeta+Shift+m");
  await page.keyboard.type("Which word?");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Alt+Enter");
  const thread = page.getByRole("dialog", { name: "Comments" });
  await expect(thread.getByRole("textbox")).toBeFocused();
  await back("a thread's reply box");
  await expect(thread).toBeHidden();

  await page.keyboard.press("ControlOrMeta+/");
  await expect(page.getByRole("menu")).toBeVisible();
  await back("the block menu");

  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(page.getByRole("listbox")).toBeVisible();
  await back("the / menu");
});

test("below 640px a comment's thread opens by keyboard", async ({ page }) => {
  // with the margin hidden, the cursor in commented text and Alt+Enter put focus in its thread's reply box; Escape gives it back
  await page.setViewportSize({ width: 600, height: 800 });
  const text = await atEnd(page);
  await page.keyboard.type("worth a word");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+Shift+m");
  await page.keyboard.type("Which word?");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("group", { name: "Comments in the margin" })).toBeHidden();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Alt+Enter");
  const thread = page.getByRole("dialog", { name: "Comments" });
  await expect(thread.getByRole("article")).toHaveText([/Which word\?/]);
  await expect(thread.getByRole("textbox")).toBeFocused();
  await page.keyboard.type("This one");
  await page.keyboard.press("Enter");
  await expect(thread.getByRole("article")).toHaveText([/Which word\?/, /This one/]);
  await page.keyboard.press("Escape");
  await expect(thread).toBeHidden();
  await expect(text).toBeFocused();
});

test("copied blocks paste back via their own clipboard data", async ({ page }) => {
  // blocks copied from Notion paste as themselves: a toggle with its body, from Notion's own clipboard data
  const text = await atEnd(page);
  const block = (id: string, type: string, title: string, content?: string[]) => ({ value: { id, type, properties: { title: [[title]] }, content } });
  const json = JSON.stringify({
    blocks: [{ blockId: "t", blockSubtree: { block: { t: block("t", "toggle", "Pasted toggle", ["b"]), b: block("b", "text", "Its body") } } }],
  });
  await text.evaluate((node, json) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Pasted toggle\nIts body");
    data.setData("text/_notion-blocks-v3-production", json);
    node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, json);
  const toggle = text.locator('[data-list-kind="toggle"]', { hasText: "Pasted toggle" });
  await expect(toggle.locator("p")).toHaveText(["Pasted toggle", "Its body"]);
});

test("a long menu keeps its scrollbar thumb", async ({ page }) => {
  // the slash menu scrolls with a thumb it draws itself, so it shows while the list is still, not only while it scrolls
  const text = await atEnd(page);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  const list = page.getByRole("listbox", { name: "Blocks" });
  await expect(list).toBeVisible();
  const scroller = await list.evaluate((node) => {
    let el: Element | null = node;
    while (el && !/auto|scroll/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
    if (!el) return null;
    return {
      overflows: el.scrollHeight > el.clientHeight,
      width: getComputedStyle(el, "::-webkit-scrollbar").width,
      thumb: getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor,
    };
  });
  expect(scroller?.overflows).toBe(true);
  expect(scroller?.width).toBe("6px");
  expect(scroller?.thumb).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
  await expect(text.locator("[data-autocomplete-query]")).toHaveCount(1);
});
