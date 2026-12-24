import type { Page } from "@playwright/test";
import { expect, test } from "./test";

/*
 * The text's tokens for what it once wrote as fixed values: their defaults draw what those values
 * drew, and setting one restyles its part with no rule of your own. Measured on blocks pasted into
 * an editor with the registry's text classes, sized as a page with no style around it.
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
  const editor = page.getByLabel("Markdown demo");
  await editor.getByRole("heading", { name: "Release notes" }).click();
  // Pasted before the page's own text, so each block measured is the first of its kind.
  await editor.evaluate(
    (root, [html, tokens]) => {
      root.style.cssText += "; width: 400px; font-size: 16px; line-height: 24px";
      for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value);
      root.dataset.testBlocks = "";
      const data = new DataTransfer();
      data.setData("text/html", html);
      root.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    },
    [BLOCKS, tokens] as const,
  );
  await expect(editor.getByRole("heading", { name: "Heading", exact: true })).toBeVisible();
  return editor;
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

test("the text's tokens default to what it drew before", { tag: "@landing" }, async ({ page }) => {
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
    // 0.5rem since the default look took Notion's tighter dividers.
    divider: "oklch(0.922 0 0) 8px",
    code: "1.36px 4.08px 3.4px",
    // The page's tab size: Tailwind's preflight sets 4.
    pre: "16px 4",
    quote: "0px 0px 0px 14.4px",
    callout: "16px 8px 0px",
    item: "0px",
  });
});

/** A long name in a code block in a phone's column: the editor a grid item, stretched to the column, whose content would set its least width. */
const phoneCode = (page: Page) =>
  page.evaluate(() => {
    const column = document.createElement("div");
    column.style.cssText = "display: grid; width: 358px";
    // The editor's own elements, emptied, so each keeps the classes the editor gave it.
    const source = document.querySelector<HTMLElement>("[aria-label='Markdown demo']")!;
    const copy = <E extends Element>(element: E) => element.cloneNode(false) as E;
    const editor = copy(source);
    const pre = copy(source.querySelector("pre")!);
    const code = copy(source.querySelector("pre code")!);
    code.textContent = `const ${"aVeryLongIdentifier".repeat(8)} = 1;`;
    pre.append(code);
    editor.append(Object.assign(copy(source.querySelector("p")!), { textContent: "Text" }), pre);
    column.append(editor);
    document.body.prepend(column);
    const widths = {
      editor: editor.getBoundingClientRect().width,
      // The editor's width less its own padding: the block fills the text's column and no more.
      fills:
        pre.getBoundingClientRect().width ===
        editor.clientWidth - Number.parseFloat(getComputedStyle(editor).paddingLeft) - Number.parseFloat(getComputedStyle(editor).paddingRight),
      scrolls: pre.scrollWidth > pre.clientWidth,
      lines: Math.round(code.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(code).lineHeight)),
    };
    column.remove();
    return widths;
  });

test("a long code line scrolls inside a content-sized column", async ({ page }) => {
  // a long line of code stays in its column where the editor is sized by its content, and scrolls there
  await page.goto("/examples/markdown/");
  await expect(page.getByLabel("Markdown demo").locator("pre")).toBeVisible();
  expect(await phoneCode(page)).toEqual({ editor: 358, fills: true, scrolls: true, lines: 1 });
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
