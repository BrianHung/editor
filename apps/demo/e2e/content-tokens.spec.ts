import { expect, type Page, test } from "@playwright/test";

/*
 * content.css's tokens for what it once wrote as fixed values: their defaults draw what those values
 * drew, and setting one restyles its part with no rule of your own. Measured on blocks as the
 * editor renders them, in a page with content.css and no style around them.
 */
const BLOCKS = `
  <h2>Heading</h2>
  <p>Text with <a href="#">a link</a></p>
  <div data-node="checklist_item" data-checked="false"><span data-slot="checklist-box"></span><div data-slot="checklist-text"><p>To do</p></div></div>
  <div data-node="checklist_item" data-checked="true"><span data-slot="checklist-box"></span><div data-slot="checklist-text"><p>Done</p></div></div>
  <ul data-node="toggle_list"><li><p><span data-slot="toggle-button" aria-expanded="true"></span>Toggle</p></li></ul>
  <pre><code>${"long line ".repeat(40)}</code></pre>
  <hr>
  <p>Inline <code>code</code></p>
  <blockquote><p>Quote</p></blockquote>
  <aside data-node="callout"><span data-slot="callout-icon">💡</span><div data-slot="callout-body"><p>Callout</p></div></aside>
  <ul><li><p>Item</p></li></ul>
`;

async function blocks(page: Page, tokens: Record<string, string> = {}) {
  await page.goto("/examples/markdown/");
  await page.evaluate(
    ([html, tokens]) => {
      const root = document.createElement("div");
      root.dataset.slot = "editor-content";
      root.dataset.testBlocks = "";
      root.style.cssText = "width: 400px; font-size: 16px; line-height: 24px";
      for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value);
      root.innerHTML = html;
      document.body.prepend(root);
    },
    [BLOCKS, tokens] as const,
  );
  return page.locator("[data-test-blocks]");
}

const measure = (page: Page) =>
  page.locator("[data-test-blocks]").evaluate((root) => {
    const $ = (selector: string) => root.querySelector(selector)!;
    const style = (selector: string, pseudo?: string) => getComputedStyle($(selector), pseudo);
    const rect = (selector: string) => $(selector).getBoundingClientRect();
    const box = style("[data-slot=checklist-box]");
    const check = style('[data-checked="true"] [data-slot=checklist-box]', "::after");
    const code = $("pre code") as HTMLElement;
    // From the top of the summary's line: (24px - the 20px button) / 2, then the offset.
    const line = rect("[data-slot=toggle-button]").top - rect("[data-node=toggle_list] p").top;
    return {
      box: `${box.width} ${box.borderTopWidth} ${box.borderTopColor} ${box.borderTopLeftRadius}`,
      gap: style("[data-node=checklist_item]").columnGap,
      check: `${check.display} ${check.maskSize.split(" ")[0]}`,
      glyph: check.maskImage.includes("M12.7") ? "tick" : check.maskImage,
      text: `${style("p").padding} ${style("h2").padding} ${style("[data-node=checklist_item]").padding}`,
      heading: style("h2").letterSpacing,
      toggle: line,
      wraps: code.scrollWidth <= (code.parentElement as HTMLElement).clientWidth,
      whiteSpace: getComputedStyle(code).whiteSpace,
      link: `${style("a").textUnderlineOffset} ${style("a").textDecorationThickness} ${style("a").opacity}`,
      divider: `${style("hr").borderTopColor} ${style("hr").marginTop}`,
      code: `${style("p code").padding} ${style("p code").borderRadius}`,
      pre: `${style("pre").padding} ${style("pre").tabSize}`,
      quote: style("blockquote").padding,
      callout: `${style("[data-node=callout]").padding} ${style("[data-node=callout]").columnGap} ${style("[data-slot=callout-body]").padding}`,
      item: style("li > p").padding,
    };
  });

test("content.css's new tokens default to what it drew before", async ({ page }) => {
  await blocks(page);
  expect(await measure(page)).toEqual({
    // 1.5px, which Chrome computes as a whole pixel; the colors are the page's shadcn --foreground and --border.
    box: "16px 1px oklch(0.145 0 0) 3.2px",
    gap: "8px",
    check: "block 100%",
    glyph: "tick",
    text: "0px 0px 0px",
    heading: "normal",
    toggle: 2,
    wraps: false,
    whiteSpace: "pre",
    link: "3px auto 1",
    divider: "oklch(0.922 0 0) 12px",
    code: "1.36px 4.08px 3.4px",
    // The page's tab size: Tailwind's preflight sets 4.
    pre: "16px 4",
    quote: "0px 0px 0px 14.4px",
    callout: "16px 8px 0px",
    item: "0px",
  });
});

test("content.css tokens restyle every block kind", async ({ page }) => {
  // content.css's tokens restyle to-dos, line blocks, lists, toggles, code, quotes, callouts, links and dividers
  await blocks(page, {
    "--editor-checklist-size": "20px",
    "--editor-checklist-border-width": "2px",
    "--editor-checklist-border": "rgb(255, 0, 0)",
    "--editor-checklist-radius": "4px",
    "--editor-checklist-gap": "12px",
    "--editor-checklist-check-size": "14px",
    "--editor-checklist-check-display": "none",
    "--editor-checklist-check-image": "linear-gradient(red, red)",
    "--editor-block-padding-block": "3px",
    "--editor-block-padding-inline": "2px",
    "--editor-heading-letter-spacing": "-0.5px",
    "--editor-toggle-offset-y": "3px",
    "--editor-code-white-space": "pre-wrap",
    "--editor-link-underline-offset": "10%",
    "--editor-link-underline-thickness": "2px",
    "--editor-link-opacity": "0.7",
    "--editor-divider": "rgb(0, 0, 255)",
    "--editor-divider-margin-block": "6px",
    "--editor-code-inline-padding": "2px 4px",
    "--editor-code-inline-radius": "4px",
    "--editor-code-block-padding-block": "36px",
    "--editor-code-block-padding-inline": "22px",
    "--editor-code-tab-size": "2",
    "--editor-quote-padding": "0 0 0 22px",
    "--editor-callout-padding": "12px",
    "--editor-callout-gap": "0px",
    "--editor-callout-body-padding": "8px",
    "--editor-list-item-padding-block": "3px",
  });
  expect(await measure(page)).toEqual({
    box: "20px 2px rgb(255, 0, 0) 4px",
    gap: "12px",
    check: "none 14px",
    glyph: "linear-gradient(rgb(255, 0, 0), rgb(255, 0, 0))",
    text: "3px 2px 3px 2px 3px 0px 3px 2px",
    heading: "-0.5px",
    // 2px, then the 3px offset and the summary's 3px padding.
    toggle: 8,
    wraps: true,
    whiteSpace: "pre-wrap",
    link: "10% 2px 0.7",
    divider: "rgb(0, 0, 255) 6px",
    code: "2px 4px 4px",
    pre: "36px 22px 2",
    quote: "0px 0px 0px 22px",
    callout: "12px 0px 8px",
    item: "3px 0px",
  });
});

/** A long name in a code block in a phone's column: the editor a grid item, stretched to the column, whose content would set its least width. */
const phoneCode = (page: Page, whiteSpace?: string) =>
  page.evaluate((whiteSpace) => {
    const column = document.createElement("div");
    column.style.cssText = "display: grid; width: 358px";
    column.innerHTML = `<div data-slot="editor-content"><p>Text</p><pre><code>const ${"aVeryLongIdentifier".repeat(8)} = 1;</code></pre></div>`;
    const editor = column.firstElementChild as HTMLElement;
    if (whiteSpace) editor.style.setProperty("--editor-code-white-space", whiteSpace);
    document.body.prepend(column);
    const pre = column.querySelector("pre")!;
    const code = pre.querySelector("code")!;
    const widths = {
      editor: editor.getBoundingClientRect().width,
      pre: pre.getBoundingClientRect().width,
      scrolls: pre.scrollWidth > pre.clientWidth,
      lines: Math.round(code.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(code).lineHeight)),
    };
    column.remove();
    return widths;
  }, whiteSpace);

test("a long code line scrolls inside a content-sized column", async ({ page }) => {
  // a long line of code stays in its column where the editor is sized by its content, and scrolls there
  await page.goto("/examples/markdown/");
  expect(await phoneCode(page)).toEqual({ editor: 358, pre: 358, scrolls: true, lines: 1 });
});

test("pre-wrap code wraps a long name in its column", async ({ page }) => {
  // with --editor-code-white-space: pre-wrap, a name longer than the column wraps inside it rather than scrolling
  await page.goto("/examples/markdown/");
  const { lines, ...widths } = await phoneCode(page, "pre-wrap");
  expect(widths).toEqual({ editor: 358, pre: 358, scrolls: false });
  expect(lines).toBeGreaterThan(2);
});

test("a heading inherits the text's letter-spacing", async ({ page }) => {
  // a heading with no letter-spacing of its own has the text's, however the text's was set
  const root = await blocks(page);
  // A class of the host's on the editor, not the token.
  await root.evaluate((el) => {
    el.style.letterSpacing = "-0.25px";
  });
  await expect(root.locator("h2")).toHaveCSS("letter-spacing", "-0.25px");
});

/** Where each top-level block's edges and its text's are, from the editor's sides: `left right`. */
const sides = (page: Page) =>
  page.locator("[data-test-blocks]").evaluate((root) => {
    const edge = root.getBoundingClientRect();
    const at = (r: DOMRect) => `${r.left - edge.left} ${edge.right - r.right}`;
    const box = (selector: string) => at(root.querySelector(selector)!.getBoundingClientRect());
    const text = (selector: string) => {
      const el = root.querySelector(selector)!;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return `${r.left + Number.parseFloat(s.paddingLeft) - edge.left} ${edge.right - r.right + Number.parseFloat(s.paddingRight)}`;
    };
    return {
      text: text(":scope > p"),
      code: box(":scope > pre"),
      quote: box(":scope > blockquote"),
      callout: box(":scope > aside"),
      divider: box(":scope > hr"),
      picture: box(":scope > figure"),
      // Another package's table: its scroll area, in the element a React editor wraps it in.
      table: box(":scope > div:has(> .tableWrapper)"),
      tableArea: box(".tableWrapper"),
    };
  });

const BOXES = `
  <p>Text</p>
  <pre><code>code</code></pre>
  <blockquote><p>Quote</p></blockquote>
  <aside data-node="callout"><span data-slot="callout-icon">💡</span><div data-slot="callout-body"><p>Callout</p></div></aside>
  <hr>
  <figure data-slot="media-block" data-node="image" data-fill><div data-slot="media-frame"><img alt="" style="height: 20px"></div></figure>
  <div><div class="tableWrapper"><table><tbody><tr><td>Cell</td></tr></tbody></table></div></div>
`;

async function boxes(page: Page, tokens: Record<string, string>) {
  await page.goto("/examples/markdown/");
  await page.evaluate(
    ([html, tokens]) => {
      const root = document.createElement("div");
      root.dataset.slot = "editor-content";
      root.dataset.testBlocks = "";
      root.style.cssText = "width: 400px";
      for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value);
      root.innerHTML = html;
      document.body.prepend(root);
    },
    [BOXES, tokens] as const,
  );
}

test("boxes align to the text and tables to the column", async ({ page }) => {
  // a box stands at the text's sides and a table at the column's, by what they are, whichever package drew them
  await boxes(page, { "--editor-block-padding-inline": "2px" });
  expect(await sides(page)).toEqual({
    text: "2 2",
    code: "2 2",
    quote: "2 2",
    callout: "2 2",
    divider: "2 2",
    picture: "2 2",
    table: "0 0",
    tableArea: "0 0",
  });
});

test("--editor-box-margin-inline sets boxes apart", async ({ page }) => {
  await boxes(page, { "--editor-block-padding-inline": "2px", "--editor-box-margin-inline": "0px" });
  expect(await sides(page)).toEqual({
    text: "2 2",
    code: "0 0",
    quote: "0 0",
    callout: "0 0",
    divider: "0 0",
    picture: "0 0",
    table: "0 0",
    tableArea: "0 0",
  });
});

/** How far each line's text box ends from the editor's end side. */
const ends = (page: Page) =>
  page.locator("[data-test-blocks]").evaluate((root) => {
    const edge = root.getBoundingClientRect().right;
    const end = (selector: string) => {
      const el = root.querySelector(selector)!;
      return edge - el.getBoundingClientRect().right + Number.parseFloat(getComputedStyle(el).paddingRight);
    };
    return {
      paragraph: end(":scope > p"),
      bullet: end(":scope > ul:not([data-node=toggle_list]) > li > p"),
      toggle: end("[data-node=toggle_list] > li > p"),
      todo: end("[data-slot=checklist-text]"),
      flat: end(".list-content > p"),
    };
  });

const LISTS = `
  <p>Text</p>
  <ul><li><p>Item</p></li></ul>
  <ul data-node="toggle_list"><li><p><span data-slot="toggle-button" aria-expanded="true"></span>Toggle</p></li></ul>
  <div data-node="checklist_item" data-checked="false"><span data-slot="checklist-box"></span><div data-slot="checklist-text"><p>To do</p></div></div>
  <div class="prosemirror-flat-list" data-list-kind="bullet"><div class="list-marker"></div><div class="list-content"><p>Flat</p></div></div>
`;

test("list lines end with paragraphs unless inset", async ({ page }) => {
  // a list's lines end where a paragraph's text does by default, and run past it to the column's end with an inset
  const root = await blocks(page);
  await root.evaluate((el, html) => {
    el.innerHTML = html;
  }, LISTS);
  expect(await ends(page)).toEqual({ paragraph: 0, bullet: 0, toggle: 0, todo: 0, flat: 0 });
  await root.evaluate((el) => el.style.setProperty("--editor-block-padding-inline", "2px"));
  // As Notion's: a list's inset is only the room before its markers.
  expect(await ends(page)).toEqual({ paragraph: 2, bullet: 0, toggle: 0, todo: 0, flat: 0 });
});

/** Each heading's room above it at the top level: its margin, then its padding. */
const headingRoom = (page: Page) =>
  page.locator("[data-test-blocks]").evaluate((root) =>
    Object.fromEntries(
      ["h3", "h4", "h5", "h6"].map((h) => {
        const s = getComputedStyle(root.querySelector(`:scope > ${h}`)!);
        return [h, `${s.marginTop} ${s.paddingTop}`];
      }),
    ),
  );

const HEADINGS = "<p>Text</p><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>";

test("h4 to h6 have their own spacing tokens", async ({ page }) => {
  const root = await blocks(page, {
    "--editor-block-padding-block": "8px",
    "--editor-h3-margin-start": "0px",
    "--editor-h3-padding-start": "24px",
  });
  await root.evaluate((el, html) => {
    el.innerHTML = html;
  }, HEADINGS);
  // 1em of each heading's own size (1.125em, 1em, 0.875em of 16px), over the text's padding.
  expect(await headingRoom(page)).toEqual({ h3: "0px 24px", h4: "18px 8px", h5: "16px 8px", h6: "14px 8px" });
  await root.evaluate((el) => {
    for (const [level, padding] of [
      ["4", "20px"],
      ["5", "18px"],
      ["6", "16px"],
    ]) {
      el.style.setProperty(`--editor-h${level}-margin-start`, "0px");
      el.style.setProperty(`--editor-h${level}-padding-start`, padding!);
    }
  });
  expect(await headingRoom(page)).toEqual({ h3: "0px 24px", h4: "0px 20px", h5: "0px 18px", h6: "0px 16px" });
});

test("text letter-spacing follows --editor-letter-spacing", async ({ page }) => {
  // the text's letter-spacing is --editor-letter-spacing's, and its surroundings' when the token is unset
  const root = await blocks(page);
  // A page whose own text is tracked in: the editor keeps the token's default, normal, until told otherwise.
  await page.evaluate(() => {
    document.body.style.letterSpacing = "-0.1px";
  });
  await expect(root).toHaveCSS("letter-spacing", "normal");
  await root.evaluate((el) => el.style.setProperty("--editor-letter-spacing", "0.5px"));
  await expect(root).toHaveCSS("letter-spacing", "0.5px");
  await root.evaluate((el) => el.style.setProperty("--editor-letter-spacing", "initial"));
  await expect(root).toHaveCSS("letter-spacing", "-0.1px");
  await expect(root.locator("h2")).toHaveCSS("letter-spacing", "-0.1px");
});

/** The pixels at the middle of a swatch, selected or not. */
async function highlight(page: Page, swatch: string, selected = true) {
  await page.evaluate(
    ([swatch, selected]) => {
      const selection = getSelection()!;
      selection.removeAllRanges();
      if (selected) selection.selectAllChildren(document.querySelector(swatch)!);
    },
    [swatch, selected] as const,
  );
  const box = (await page.locator(swatch).boundingBox())!;
  return page.screenshot({ clip: { x: box.x + box.width / 2 - 4, y: box.y + box.height / 2 - 4, width: 8, height: 8 } });
}

test("--editor-selection-background colors selections", async ({ page }) => {
  // --editor-selection-background colors selected text in the editor alone; unset, the page's own selection shows
  const root = await blocks(page);
  // A run of spaces in the editor and one like it outside, drawn only by their highlight.
  const inEditor = "[data-test-swatch]";
  const onPage = "[data-test-page-swatch]";
  await page.evaluate(() => {
    const swatch = (name: string) => `<p><span ${name} style="font: 32px/48px monospace; white-space: pre; color: transparent">        </span></p>`;
    document.querySelector("[data-test-blocks]")!.insertAdjacentHTML("afterbegin", swatch("data-test-swatch"));
    document.body.insertAdjacentHTML("afterbegin", swatch("data-test-page-swatch"));
  });

  // In a page with no ::selection of its own, the editor's selected text has the browser's highlight, as the page's does.
  await page.evaluate(() => {
    const strip = (rules: CSSRuleList, remove: (i: number) => void) => {
      for (let i = rules.length - 1; i >= 0; i--) {
        const rule = rules[i];
        if (rule instanceof CSSStyleRule && rule.selectorText.endsWith("::selection") && !rule.selectorText.includes("editor-content")) remove(i);
        else if (rule instanceof CSSGroupingRule) strip(rule.cssRules, (j) => rule.deleteRule(j));
      }
    };
    for (const sheet of document.styleSheets) strip(sheet.cssRules, (i) => sheet.deleteRule(i));
  });
  const browser = await highlight(page, onPage);
  expect(browser).not.toEqual(await highlight(page, onPage, false));
  expect(await highlight(page, inEditor)).toEqual(browser);

  // A page's own ::selection shows in the editor too. It is in a layer before the editor's (Tailwind's
  // base, in this page), so the token below wins over it.
  await page.addStyleTag({ content: "@layer base { ::selection { background: rgb(255, 200, 0) } }" });
  const colors = () =>
    page.evaluate((swatches) => swatches.map((s) => getComputedStyle(document.querySelector(s)!, "::selection").backgroundColor), [inEditor, onPage]);
  expect(await colors()).toEqual(["rgb(255, 200, 0)", "rgb(255, 200, 0)"]);
  expect(await highlight(page, inEditor)).toEqual(await highlight(page, onPage));

  // Set, the token colors the editor's selected text alone.
  await root.evaluate((el) => el.style.setProperty("--editor-selection-background", "rgb(35, 131, 226)"));
  expect(await colors()).toEqual(["rgb(35, 131, 226)", "rgb(255, 200, 0)"]);
  expect(await highlight(page, inEditor)).not.toEqual(await highlight(page, onPage));

  // An unlayered ::selection of the page's wins over the editor's layers, token and all.
  await page.addStyleTag({ content: "::selection { background: rgb(0, 160, 80) }" });
  expect(await colors()).toEqual(["rgb(0, 160, 80)", "rgb(0, 160, 80)"]);
});

/** Where a list's markers and text are, and how they are drawn. */
const markers = (page: Page) =>
  page.locator("[data-test-blocks]").evaluate((root) => {
    const edge = root.getBoundingClientRect().left;
    const x = (el: Element) => el.getBoundingClientRect().left - edge;
    const before = (el: Element) => getComputedStyle(el, "::before");
    const bullet = root.querySelector(":scope > ul > li")!;
    const number = root.querySelector(":scope > ol > li")!;
    const flat = root.querySelector('.prosemirror-flat-list[data-list-kind="bullet"] > .list-marker')!;
    const box = root.querySelector("[data-node=checklist_item] > [data-slot=checklist-box]")!;
    return {
      bullet: `${before(bullet).content} ${before(bullet).width} ${before(bullet).fontSize} ${getComputedStyle(bullet).listStyleType}`,
      number: before(number).content,
      flat: `${x(flat)} ${flat.getBoundingClientRect().width} ${before(flat).content}`,
      text: [":scope > ul > li > p", ":scope > ol > li > p", ".list-content > p", "[data-slot=checklist-text]"].map((s) => x(root.querySelector(s)!)),
      todo: `${x(box)} ${Math.round((box.getBoundingClientRect().top - root.querySelector("[data-node=checklist_item]")!.getBoundingClientRect().top) * 10) / 10}`,
    };
  });

const MARKERS = `
  <ul><li><p>Bullet</p></li></ul>
  <ol><li><p>Number</p></li></ol>
  <div class="prosemirror-flat-list" data-list-kind="bullet"><div class="list-marker"></div><div class="list-content"><p>Flat</p></div></div>
  <div data-node="checklist_item" data-checked="false"><span data-slot="checklist-box"></span><div data-slot="checklist-text"><p>To do</p></div></div>
`;

test("--editor-list-markers: boxed centers markers", async ({ page }) => {
  // --editor-list-markers: boxed draws each marker, and a to-do's box, centered in a --editor-list-marker-width box; unset, the browser's markers
  const root = await blocks(page, { "--editor-list-indent": "32px", "--editor-checklist-size": "16px", "--editor-checklist-gap": "10px" });
  await root.evaluate((el, html) => {
    el.innerHTML = html;
  }, MARKERS);
  // The box 4px down in a 24px line: half the room, then --editor-checklist-offset-y's 0.05em.
  expect(await markers(page)).toEqual({
    bullet: "none auto 16px disc",
    number: "none",
    flat: "32 0 none",
    text: [32, 32, 32, 26],
    todo: "0 4.8",
  });
  await root.evaluate((el) => {
    for (const [name, value] of Object.entries({
      "--editor-block-padding-inline": "2px",
      "--editor-list-markers": "boxed",
      "--editor-list-bullet-font": "24px / 1 Arial, sans-serif",
      "--editor-list-bullet-offset-y": "-0.5px",
      "--editor-checklist-offset-y": "0px",
    }))
      el.style.setProperty(name, value);
  });
  // Each marker in a 24px box 2px in, its text 32px in; the to-do's box centered in one, 4px into its line.
  expect(await markers(page)).toEqual({
    bullet: "counter(list-item, disc) 24px 24px none",
    number: 'counter(list-item) "."',
    flat: "2 24 counter(list-item, disc)",
    text: [32, 32, 32, 32],
    todo: "6 4",
  });
});

test("--editor-toggle-heading-indent insets the body", async ({ page }) => {
  // --editor-toggle-heading-indent sets a toggle heading's blocks in from its heading's text
  const root = await blocks(page);
  await root.evaluate((el) => {
    el.innerHTML = '<div data-node="toggle_heading"><h2><span data-slot="toggle-button" aria-expanded="true"></span>Plan</h2><p>Inside</p></div>';
  });
  const inside = root.locator("[data-node=toggle_heading] > p");
  await expect(inside).toHaveCSS("margin-left", "0px");
  await root.evaluate((el) => el.style.setProperty("--editor-toggle-heading-indent", "6px"));
  await expect(inside).toHaveCSS("margin-left", "6px");
});

test("--editor-menu-highlight-ring rings the keyed row", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear", exact: true }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description");
  await text.locator(":scope > p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await page.keyboard.press("ArrowDown");
  const row = page.getByRole("listbox", { name: "Blocks" }).locator("[data-highlighted]");
  await expect(row).toHaveCSS("box-shadow", "none");
  await page.evaluate(() => document.documentElement.style.setProperty("--editor-menu-highlight-ring", "rgb(255, 0, 0) 0px 0px 0px 2px"));
  await expect(row).toHaveCSS("box-shadow", "rgb(255, 0, 0) 0px 0px 0px 2px");
});
