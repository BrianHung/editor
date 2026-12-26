import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { docEnd, focusSettled, lineEnd, selectToLineStart } from "./keys";
import { css, inside, listLayout } from "./measured";
import { positioned, toMiddle } from "./position";

/** The Linear scene's comment box, empty and focused. */
async function comment(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear", exact: true }).click();
  const scene = page.getByRole("region", { name: "Linear" });
  const box = scene.getByRole("textbox").last();
  await box.click();
  // Measured once the click's scroll and the fonts have settled, so the lines above stay put.
  await focusSettled(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return { scene, box };
}

/** The Linear scene's issue description, the caret on a new line after the list it ends with. */
async function description(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear", exact: true }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByRole("textbox", { name: "Issue description" });
  await text.click();
  await focusSettled(page);
  await page.keyboard.press(docEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter"); // out of the list it ends with
  return text;
}

/*
 * Measured in Linear, kept here so a change to a token or to the content styles under them fails a
 * test rather than drifts: the description's type and spacing (1bc79385; its text agrees with
 * coauthor's docs/parity/linear-issue.linear.json), its lists, to-dos, code and quotes (styles/linear.css),
 * and the comment box (coauthor's docs/parity/linear-comment.linear.json). Offsets are read from
 * inside a box's border, so its half-pixel ring, drawn a whole pixel at 1x, moves nothing.
 */
test("issue: description heading sizes and spacing", async ({ page }) => {
  // Linear: a description's headings are 22, 19 and 17px, 48, 32 and 24px under the text above; text sits 16px under a title, 6px under a subheading
  const text = await description(page);
  for (const line of ["# One", "under one", "## Two", "under two", "### Three", "under three"]) {
    await page.keyboard.type(line);
    await page.keyboard.press("Enter");
  }
  await page.keyboard.press("Backspace");
  const blocks = text.locator(":scope > *");
  const styles = () =>
    blocks.evaluateAll((els) =>
      els
        .slice(els.findIndex((el) => el.textContent === "One"))
        .slice(0, 6)
        .map((el) => {
          const s = getComputedStyle(el);
          return `${el.tagName} ${s.fontSize}/${s.lineHeight} ${s.fontWeight} ${s.letterSpacing} ${s.marginTop}`;
        }),
    );
  await expect
    .poll(styles)
    .toEqual([
      "H1 22px/29.6px 600 -0.07px 48px",
      "P 15px/24px 450 -0.1px 16px",
      "H2 19px/28px 600 0.05px 32px",
      "P 15px/24px 450 -0.1px 16px",
      "H3 17px/24px 600 0.1px 24px",
      "P 15px/24px 450 -0.1px 6px",
    ]);
});

test("issue, as measured: body text, lists and quotes", { tag: "@landing" }, async ({ page }) => {
  // Linear, as measured: Inter at 15/24px, 450, -0.1px; a list 6px under the text, its items 6px apart and 24px in a level; 22px around a quote and a code block
  const text = await description(page);
  expect(await css(text, ["font-family", "font-size", "line-height", "font-weight", "letter-spacing"])).toEqual({
    "font-family": expect.stringMatching(/^"Inter Variable", /),
    "font-size": "15px",
    "line-height": "24px",
    "font-weight": "450",
    "letter-spacing": "-0.1px",
  });
  for (const line of ["above", "- one", "two"]) {
    await page.keyboard.type(line);
    await page.keyboard.press("Enter");
  }
  await page.keyboard.press("Tab");
  await page.keyboard.type("in a level");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter"); // out of both lists
  await page.keyboard.type("> a quote");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  // ``` and a space make the block, as Linear's do.
  await page.keyboard.type("``` code");
  // Each block's text from the description's edge, and how far under the block before it it starts.
  const layout = () =>
    text.evaluate((root) => {
      const edge = root.getBoundingClientRect();
      const lines = [...root.querySelectorAll(":scope > :not(ul, ol), li > p")].map((el) => ({ el, box: el.getBoundingClientRect() }));
      const at = (find: (el: Element) => boolean) => {
        const i = lines.findIndex(({ el }) => find(el));
        const { el, box } = lines[i]!;
        return `${el.tagName === "P" ? el.textContent : el.tagName}: ${box.x - edge.x} in, ${Math.round((box.y - lines[i - 1]!.box.bottom) * 100) / 100} under`;
      };
      return [
        ...["one", "two", "in a level"].map((t) => at((el) => el.tagName === "P" && el.textContent === t)),
        at((el) => el.tagName === "BLOCKQUOTE"),
        at((el) => el.tagName === "PRE"),
      ];
    });
  await expect
    .poll(layout)
    .toEqual(["one: 24 in, 6 under", "two: 24 in, 6 under", "in a level: 48 in, 6 under", "BLOCKQUOTE: 0 in, 22 under", "PRE: 0 in, 22 under"]);
  // A quote: a 4px bar, rounded, 16px before its text.
  const quote = text.locator("blockquote");
  expect(await css(quote, ["padding-inline-start"])).toEqual({ "padding-inline-start": "16px" });
  expect(await css(quote, ["width", "border-radius"], "::before")).toEqual({ width: "4px", "border-radius": "2px" });
  // Bullets: a disc, then a circle, each centred in 7.5px, 3.75px past the text's edge.
  expect(await text.locator("li").evaluateAll((els) => els.map((el) => getComputedStyle(el, "::before").content))).toEqual(
    expect.arrayContaining([expect.stringContaining("disc"), expect.stringContaining("circle")]),
  );
  // From the item's text: 24px in less 3.75px.
  expect(
    await text
      .locator("li")
      .first()
      .evaluate((li) => {
        const marker = getComputedStyle(li, "::before");
        return { width: marker.width, fromText: parseFloat(marker.left) - parseFloat(getComputedStyle(li).paddingInlineStart) };
      }),
  ).toEqual({ width: "7.5px", fromText: -20.25 });
});

test("issue, as measured: inline code and code blocks", async ({ page }) => {
  // Linear, as measured: code at 12/20px, inline at 15/16 of the text; a code block's gutter 16px in and 20px from the code, its header 6px down and 10px in
  const text = await description(page);
  await page.keyboard.type("an `inline` word");
  expect(await css(text.locator(":not(pre) > code").last(), ["font-family", "font-size", "padding", "border-radius"])).toEqual({
    "font-family": expect.stringMatching(/^"Berkeley Mono", /),
    "font-size": "14.0625px",
    padding: "0.5px 3.51562px",
    "border-radius": "2.8125px",
  });
  await page.keyboard.press("Enter");
  await page.keyboard.type("```let a = 1;");
  const pre = text.locator("pre");
  expect(await css(pre, ["font-family", "font-size", "line-height", "border-radius"])).toEqual({
    "font-family": expect.stringMatching(/^"Berkeley Mono", /),
    "font-size": "12px",
    "line-height": "20px",
    "border-radius": "6px",
  });
  expect(await css(pre.locator("[data-slot=code-gutter]"), ["padding-top", "padding-left"])).toEqual({ "padding-top": "12px", "padding-left": "16px" });
  expect(await css(pre.locator("code"), ["padding"])).toEqual({ padding: "12px 16px 12px 0px" });
  const gap = await pre.evaluate((el) => {
    const range = (node: Node) => {
      const r = document.createRange();
      r.selectNodeContents(node);
      return r.getClientRects()[0]!;
    };
    return range(el.querySelector("code")!).x - range(el.querySelector("[data-slot=code-gutter]")!).right;
  });
  expect(gap).toBe(20);
  await pre.hover();
  const header = pre.locator("[data-slot=code-header]");
  await expect(header).toHaveCSS("opacity", "1");
  const at = await inside(header, pre);
  expect([at.top, at.right]).toEqual([6, 10]);
  expect(await css(header.locator("[data-slot=code-language]"), ["font-size"])).toEqual({ "font-size": "12px" });
  const buttons = await header
    .locator("[data-slot=code-actions] button")
    .evaluateAll((els) => els.map((el) => `${el.getBoundingClientRect().width}x${el.getBoundingClientRect().height}`));
  expect(new Set(buttons)).toEqual(new Set(["26x26"]));
});

test("issue, as measured: to-do boxes and text", async ({ page }) => {
  // Linear, as measured: a to-do's 14px box, rounded 3px, its text 24px in and 10px after it, at 65% when done; nested and flat lists alike
  await page.goto("/gallery/#linear");
  const nested = await listLayout(page.getByLabel("Linear nested lists"));
  expect(nested.items.map(({ text, x }) => `${text} ${x}`)).toEqual([
    "Bullets 24",
    "a level in 48",
    "and another 72",
    "Numbers 24",
    "a level in 48",
    "and another 72",
    "A to-do, done 24",
    "One still to do 24",
  ]);
  // Lines 24px tall, 6px apart within a list, 16px between lists of different kinds.
  const ys = nested.items.map(({ y }) => y);
  expect(ys.slice(1).map((y, i) => y - ys[i]!)).toEqual([30, 30, 40, 30, 30, 40, 30]);
  const todo = { x: 0, size: "14x14", radius: "3px", gap: 10 };
  expect(nested.todos).toEqual([
    { ...todo, done: "none 0.65" },
    { ...todo, done: "none 1" },
  ]);
  expect(await listLayout(page.getByLabel("Linear flat lists"))).toEqual(nested);
});

test("issue, as measured: the comment box row", async ({ page }) => {
  // Linear, as measured: the comment box is one row with 10px corners: a 20px avatar on the text's line, the text 12px down, send a 24px circle 16px in
  const { scene, box } = await comment(page);
  const composer = scene.locator("[data-slot=message-composer]");
  expect(await css(composer, ["border-radius", "padding"])).toEqual({ "border-radius": "10px", padding: "12px 16px" });
  expect(await css(box, ["font-size", "line-height", "font-weight"])).toEqual({ "font-size": "15px", "line-height": "24px", "font-weight": "450" });
  const avatar = await inside(composer.locator("[data-slot=comment-composer-leading] > *"), composer);
  expect([avatar.top, avatar.left]).toEqual([14, 16]);
  const line = await inside(box.locator("p").first(), composer);
  expect([line.top, line.left]).toEqual([12, 44]);
  const send = await inside(scene.getByRole("button", { name: "Send" }), composer);
  expect([send.top, send.right, send.bottom]).toEqual([12, 16, 12]);
  // A circle: rounded-full, whose radius Chromium reports as the largest length it keeps.
  expect(await css(scene.getByRole("button", { name: "Send" }), ["width", "height"])).toEqual({ width: "24px", height: "24px" });
  expect(Number.parseFloat(await scene.getByRole("button", { name: "Send" }).evaluate((el) => getComputedStyle(el).borderRadius))).toBeGreaterThanOrEqual(12);
});

test("issue: / opens blocks below the caret", async ({ page }) => {
  // A window with room under the comment box, which ends the scene.
  await page.setViewportSize({ width: 1280, height: 1000 });
  const { box } = await comment(page);
  await toMiddle(box);
  await page.keyboard.type("/numb");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option")).toHaveText([/Numbered list/]);
  await expect(box.locator("[data-autocomplete-query]")).toHaveText("/numb");
  // A row ends with the Markdown that makes the block, not its keys.
  await expect(menu.getByRole("option").locator("[data-slot=slash-menu-markdown]")).toHaveText("1.");
  await expect(menu.getByRole("option").locator("[data-slot=slash-menu-shortcut]")).toBeHidden();
  const caret = (await box.boundingBox())!;
  expect((await positioned(menu)).y).toBeGreaterThan(caret.y);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(box).toHaveText("/numb");
  await expect(box.locator("[data-autocomplete-query]")).toHaveCount(0);
});

test("issue: Enter in the comment menu picks, not sends", async ({ page }) => {
  const { scene, box } = await comment(page);
  const before = await scene.locator("article").count();
  await page.keyboard.type("/numb");
  await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option")).toHaveText([/Numbered list/]);
  await page.keyboard.press("Enter");
  await expect(box.locator("ol")).toHaveCount(1);
  await expect(scene.locator("article")).toHaveCount(before);
});

test("issue: Enter with no results sends nothing", async ({ page }) => {
  const { scene, box } = await comment(page);
  const before = await scene.locator("article").count();
  await page.keyboard.type("/zzzz");
  // Shown beside the list, which holds only options, and said by the editor's live region.
  await expect(page.getByText("No results found")).toBeVisible();
  await expect(page.locator("[data-slot=editor-announcer]", { hasText: "Blocks, no results" })).toHaveCount(1);
  await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(box).toHaveText("/zzzz");
  await expect(scene.locator("article")).toHaveCount(before);
});

test("issue: ⌘⇧9 makes a numbered list", async ({ page }) => {
  const { box } = await comment(page);
  await page.keyboard.type("one");
  await page.keyboard.press("ControlOrMeta+Shift+9");
  await expect(box.locator("ol li")).toHaveText("one");
});

test("issue: the selection toolbar pill and its … menu", async ({ page }) => {
  // Linear: the selection toolbar is a pill in Linear's order, and its … menu underlines and quotes
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear", exact: true }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description");
  await text.locator("p").first().click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.press(selectToLineStart);
  const bar = page.getByRole("toolbar", { name: "Formatting" }).filter({ has: page.getByRole("button", { name: "More" }) });
  await expect(bar).toBeVisible();
  expect(await css(bar, ["border-radius"])).toEqual({ "border-radius": "9999px" });
  // The bar's controls in order, reading through groups that only gather them (`display: contents`).
  const labels = () =>
    bar.evaluate((root) => {
      const controls = (el: Element): Element[] =>
        [...el.children].flatMap((child) => (getComputedStyle(child).display === "contents" ? controls(child) : [child]));
      return controls(root).map((e) => e.getAttribute("aria-label"));
    });
  await expect.poll(labels).toEqual(["Text style: Regular text", "List", "Bold", "Italic", "Code", "Highlight", "Link", "More"]);
  await bar.getByRole("button", { name: /Text style/ }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText([/Regular text/, /Heading 1/, /Heading 2/, /Heading 3/]);
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();

  await bar.getByRole("button", { name: "More" }).click();
  const more = page.getByRole("menu");
  await expect(more.getByRole("menuitem")).toHaveText([/Underline/, /Strikethrough/, /Quote/, /Code block/, /Collapsible section/, /Callout/]);
  await more.getByRole("menuitem", { name: /Underline/ }).click();
  await expect(text.locator("p").first().locator("u")).toHaveCount(1);
  await bar.getByRole("button", { name: "More" }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: /Quote/ }).click();
  await expect(text.locator("blockquote")).toHaveCount(1);
});

test("issue: Escape puts the toolbar away with no block selection", async ({ page }) => {
  // the first Escape from the toolbar returns to the text, the second puts the toolbar away
  const text = await description(page);
  await page.keyboard.type("put away");
  await page.keyboard.press(selectToLineStart);
  const bar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
  await expect(bar).toBeVisible();
  await page.keyboard.press("Alt+F10");
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await expect(bar).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar).toBeHidden();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("put away");
});

test("issue: code line numbers stay; two blank Enters leave", async ({ page }) => {
  // Linear: a code block's line numbers stay put while its code scrolls; Enter on two blank lines at its end leaves it
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear", exact: true }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description");
  await text.click();
  await focusSettled(page);
  await page.keyboard.press(docEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter"); // out of the list it ends with
  await page.keyboard.type(`\`\`\`const value = ${"long ".repeat(40)};`);
  const pre = text.locator("pre");
  const code = pre.locator("code");
  const gutter = pre.locator("[data-slot=code-gutter]");
  await code.evaluate((el) => {
    el.scrollLeft = 200;
  });
  expect(await code.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect(await pre.evaluate((el) => el.scrollLeft)).toBe(0);
  const [gutterBox, preBox] = [await gutter.boundingBox(), await pre.boundingBox()];
  expect(gutterBox!.x - preBox!.x).toBeLessThan(2);
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  await expect(code).toHaveText(/;$/);
  await expect(text.locator("pre + p")).toHaveText("after");
});

test("issue: a code block header's Delete removes it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear", exact: true }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description");
  await text.locator("p").first().click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.type("```const a = 1;");
  const pre = text.locator("pre");
  await pre.hover();
  const actions = await pre.locator("[data-slot=code-actions] button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(actions.at(-1)).toBe("Delete code block");
  await pre.getByRole("button", { name: "Delete code block" }).click();
  await expect(pre).toHaveCount(0);
  await expect(text).toBeFocused();
});
