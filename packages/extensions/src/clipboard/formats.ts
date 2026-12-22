import { isDOMElement } from "@editor-components/core/internal";
import { checkboxInput } from "../utils/task";

/** A list item read from markup that has no nesting of its own, with the depth it belongs at. */
interface LeveledItem {
  li: HTMLElement;
  /** 1 for the outermost list. */
  level: number;
  ordered: boolean;
  /** The first number of a numbered list, when it isn't 1. */
  start?: number | undefined;
}

/**
 * Nested `<ul>` and `<ol>` from items in order, by their levels: Word writes a list as paragraphs
 * that only say their level, and Word for the web as one list per item. A level deeper than the one
 * before by more than one is one deeper; an item of the other kind than its level's list starts a
 * new list. Returns the outermost lists.
 */
function nestByLevel(doc: Document, items: readonly LeveledItem[]): HTMLElement[] {
  const roots: HTMLElement[] = [];
  const stack: HTMLElement[] = [];
  const tag = (item: LeveledItem) => (item.ordered ? "OL" : "UL");
  for (const item of items) {
    const level = Math.min(Math.max(1, item.level), stack.length + 1);
    stack.length = Math.min(stack.length, level);
    if (stack.length === level && stack[level - 1]?.tagName !== tag(item)) stack.length = level - 1;
    let list = stack[level - 1];
    if (!list) {
      list = doc.createElement(tag(item).toLowerCase());
      if (item.ordered && item.start && item.start !== 1) list.setAttribute("start", String(item.start));
      const parent = stack[stack.length - 1];
      if (parent) {
        let last = parent.lastElementChild;
        if (!last) parent.append((last = doc.createElement("li")));
        last.append(list);
      } else roots.push(list);
      stack.push(list);
    }
    list.append(item.li);
  }
  return roots;
}

/**
 * Microsoft Word, on the desktop and on the web. Word writes a list as paragraphs, each saying its
 * list and level in `mso-list` and drawing its own marker; Word for the web writes one list per item,
 * each in a `ListContainerWrapper`, with the level in `data-aria-level`.
 */

/** `mso-list: l0 level2 lfo1`: list 0, level 2. */
const MSO_LIST = /mso-list:\s*(l\d+)\s+level(\d+)/i;

/** A marker Word drew for a numbered item: `1.`, `a)`, `(iv)`. Bullets are a symbol: `·`, `o`, `§`. */
const NUMBERED = /^\(?(\d+|[a-z]{1,3})[.)]$/i;

/** How each list level is numbered, from the `@list l0:level1 { mso-level-number-format: … }` rules in Word's styles. */
function listFormats(doc: Document): Map<string, { bullet: boolean; start?: number | undefined }> {
  const formats = new Map<string, { bullet: boolean; start?: number | undefined }>();
  const css = [...doc.querySelectorAll("style")].map((style) => style.textContent ?? "").join("\n");
  for (const [, list, level, body = ""] of css.matchAll(/@list\s+(l\d+):level(\d+)\s*\{([^}]*)\}/gi)) {
    const format = /mso-level-number-format:\s*([\w-]+)/i.exec(body)?.[1]?.toLowerCase();
    const start = /mso-level-start-at:\s*(\d+)/i.exec(body)?.[1];
    // Word leaves the format out for decimal numbers.
    formats.set(`${list}:${level}`, { bullet: format === "bullet" || format === "image", ...(start ? { start: Number(start) } : {}) });
  }
  return formats;
}

/** The marker Word drew for an item, taken out of it: the element styled `mso-list: Ignore`. */
function takeMarker(item: Element): string {
  let marker = "";
  for (const el of item.querySelectorAll("[style]")) {
    if (!/mso-list:\s*ignore/i.test(el.getAttribute("style") ?? "")) continue;
    marker += el.textContent ?? "";
    el.remove();
  }
  return marker.replace(/[\s ]+/g, "");
}

const startOf = (marker: string): number | undefined => {
  const n = /^\(?(\d+)/.exec(marker)?.[1];
  return n ? Number(n) : undefined;
};

/** Word desktop's list paragraphs as nested lists, and its empty `<o:p>` elements gone. */
function wordLists(doc: Document) {
  for (const op of [...doc.getElementsByTagName("o:p")]) op.remove();
  const paragraphs = [...doc.body.querySelectorAll("[style*=mso-list]")].filter((el) => MSO_LIST.test(el.getAttribute("style") ?? ""));
  if (!paragraphs.length) return;
  const formats = listFormats(doc);
  // Runs of list paragraphs that follow one another; a heading numbered by a list stays a heading.
  const runs: Element[][] = [];
  for (const p of paragraphs) {
    if (/^H[1-6]$/.test(p.tagName)) {
      takeMarker(p);
      continue;
    }
    const run = runs[runs.length - 1];
    const last = run?.[run.length - 1];
    if (run && last?.nextElementSibling === p) run.push(p);
    else runs.push([p]);
  }
  for (const run of runs) {
    const anchor = doc.createComment("");
    run[0]?.before(anchor);
    const items: LeveledItem[] = run.map((p) => {
      // Every paragraph here matched MSO_LIST when it was picked.
      const [, list = "", level = "1"] = MSO_LIST.exec(p.getAttribute("style") ?? "") ?? [];
      const marker = takeMarker(p);
      const format = formats.get(`${list}:${level}`);
      const known = [...formats.keys()].some((key) => key.startsWith(`${list}:`));
      const ordered = format ? !format.bullet : known || NUMBERED.test(marker);
      const li = doc.createElement("li");
      p.removeAttribute("style");
      p.removeAttribute("class");
      li.append(p);
      return { li, level: Number(level), ordered, start: ordered ? (format?.start ?? startOf(marker)) : undefined };
    });
    anchor.replaceWith(...nestByLevel(doc, items));
  }
}

/** Word for the web's lists, one per item in consecutive wrappers, as nested lists. */
function wordOnlineLists(doc: Document) {
  const runs: Element[][] = [];
  for (const wrapper of doc.body.querySelectorAll(".ListContainerWrapper")) {
    // A numbered heading is a list of one item; it stays a heading, without its number.
    const headings = wrapper.querySelectorAll("li [role=heading]");
    if (headings.length) {
      wrapper.replaceWith(...headings);
      continue;
    }
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1]?.nextElementSibling === wrapper) run.push(wrapper);
    else runs.push([wrapper]);
  }
  for (const run of runs) {
    const items: LeveledItem[] = run.flatMap((wrapper) =>
      [...wrapper.querySelectorAll("li")].map((li) => ({
        li,
        level: Number(li.getAttribute("data-aria-level")) || 1,
        ordered: li.parentElement?.tagName === "OL",
      })),
    );
    run[0]?.before(...nestByLevel(doc, items));
    for (const wrapper of run) wrapper.remove();
  }
  // The space Word for the web ends each paragraph with.
  for (const end of doc.body.querySelectorAll(".EOP")) end.remove();
}

/** Word's HTML made plain: lists from its list paragraphs, and its markup that isn't content gone. */
export function cleanWord(doc: Document) {
  wordLists(doc);
  wordOnlineLists(doc);
}

/**
 * Google Docs. It wraps what it copies in `<b id="docs-internal-guid-…">` and writes every run of
 * text as a `<span>` with all of its styles inline: bold as `font-weight: 700`, a link's underline
 * and blue on the span inside the link, and a ticked to-do struck through.
 */

/** Take CSS properties off an element's inline style. */
function unstyle(el: HTMLElement, ...properties: string[]) {
  for (const property of properties) el.style.removeProperty(property);
}

const isGoogleDocs = (doc: Document) => doc.querySelector('[id^="docs-internal-guid-"]') !== null;

/** Google Docs' HTML as its words mean it. */
export function cleanGoogleDocs(doc: Document) {
  if (!isGoogleDocs(doc)) return;
  const wrapper = doc.querySelector('b[id^="docs-internal-guid-"]');
  if (wrapper) {
    // A line break between blocks is an empty line; the one it ends with is nothing.
    for (const br of wrapper.querySelectorAll(":scope > br")) {
      if (br === wrapper.lastElementChild && !br.nextSibling?.textContent?.trim()) br.remove();
      else br.replaceWith(doc.createElement("p"));
    }
    wrapper.replaceWith(...wrapper.childNodes);
  }
  // A ticked to-do is struck through to show it is done, which its box already says.
  for (const el of doc.body.querySelectorAll<HTMLElement>('li[aria-checked="true"], li[aria-checked="true"] [style]'))
    unstyle(el, "text-decoration", "text-decoration-line");
  // A divider is copied inside a paragraph, which leaves an empty one on each side of it.
  for (const hr of doc.body.querySelectorAll("hr")) {
    for (const side of [hr.previousElementSibling, hr.nextElementSibling])
      if (side?.tagName === "P" && !side.textContent?.trim() && !side.querySelector("img")) side.remove();
  }
}

/**
 * Notion's HTML, which is its Markdown export as HTML: a to-do is an item that starts `[x]`, a
 * callout is the text `<aside>`, and colors and toggles aren't in it. Its blocks, read first when
 * `blockJSON` is registered, are `./block-json`.
 */

/** Whether HTML came from Notion: it ends with a `<!-- notionvc: … -->` comment. */
function isNotion(doc: Document): boolean {
  const walker = doc.createTreeWalker(doc.body, 128 /* NodeFilter.SHOW_COMMENT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (/^\s*notionvc:/.test(node.nodeValue ?? "")) return true;
  return false;
}

// By node type, as `instanceof` can't tell for a node from another window (the editor's, in an iframe).
const isText = (node: Node): node is Text => node.nodeType === 3;

/** The first text in an element, outside nested lists. */
function firstText(el: Element): Text | null {
  for (const child of el.childNodes) {
    if (isText(child)) {
      if (child.textContent?.trim()) return child;
      continue;
    }
    if (isDOMElement(child) && !/^(UL|OL)$/.test(child.tagName)) {
      const text = firstText(child);
      if (text) return text;
    }
  }
  return null;
}

/** Notion's HTML as its blocks mean it: `[x]` items as to-dos, and the `<aside>` text as a callout. */
export function cleanNotionHTML(doc: Document) {
  if (!isNotion(doc)) return;
  for (const li of doc.body.querySelectorAll("li")) {
    const text = firstText(li);
    const match = text && /^\s*\[( |x)\]\s*/i.exec(text.data);
    if (!text || !match) continue;
    text.data = text.data.slice(match[0].length);
    text.before(checkboxInput(doc, match[1] !== " "));
  }
  for (const start of [...doc.body.querySelectorAll(":scope > p")]) {
    if (!start.isConnected || !/^<aside>/.test(start.textContent ?? "")) continue;
    const body: Element[] = [];
    let end = start.nextElementSibling;
    while (end && end.textContent?.trim() !== "</aside>") {
      body.push(end);
      end = end.nextElementSibling;
    }
    if (!end) continue;
    const icon = (start.textContent ?? "").slice("<aside>".length).trim();
    const aside = doc.createElement("aside");
    aside.setAttribute("data-node", "callout");
    if (icon && [...icon].length <= 2) aside.setAttribute("data-icon", icon);
    const content = doc.createElement("div");
    content.setAttribute("data-slot", "callout-body");
    content.append(...body);
    aside.append(content);
    start.replaceWith(aside);
    end.remove();
  }
}

/**
 * Code written as text in a monospace font, which is how Google Docs and Word hold it: a run of
 * paragraphs all in one is a code block, and monospace words in a line are inline code.
 */

const MONOSPACE = /mono|courier|consolas|menlo|monaco|source code/i;

/** Whether a text node is set in a monospace font by an element around it, up to `block`. */
function isMonospace(text: Node, block: Element) {
  for (let el = text.parentElement; el && el !== block.parentElement; el = el.parentElement) if (MONOSPACE.test(el.style.fontFamily)) return true;
  return false;
}

/** Whether every word of a paragraph is in a monospace font: a line of a code block. */
function isCodeLine(p: Element) {
  const walker = p.ownerDocument.createTreeWalker(p, 4 /* NodeFilter.SHOW_TEXT */);
  let words = false;
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.textContent?.trim()) continue;
    if (!isMonospace(text, p)) return false;
    words = true;
  }
  return words;
}

/** The element a paragraph is alone in (Word for the web wraps each in a `<div>`), to find the next line from. */
function outer(p: Element) {
  let el = p;
  while (el.parentElement && el.parentElement.tagName === "DIV" && el.parentElement.childElementCount === 1) el = el.parentElement;
  return el;
}

/** Whether a text node is in an element that keeps its whitespace (Google Docs' `pre-wrap` spans), up to `line`. */
function keepsSpaces(text: Node, line: Element) {
  for (let el = text.parentElement; el && el !== line.parentElement; el = el.parentElement)
    if (/^(pre|pre-wrap|break-spaces)$/.test(el.style.whiteSpace)) return true;
  return false;
}

/**
 * A line's text, a `<br>` in it a line break. Its whitespace is HTML's to collapse, unless its
 * style keeps it; Word writes code's spaces as no-break ones.
 */
function lineText(line: Element) {
  let out = "";
  const walker = line.ownerDocument.createTreeWalker(line, 5 /* NodeFilter.SHOW_ELEMENT | SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeName === "BR") out += "\n";
    else if (node.nodeType === 3) out += keepsSpaces(node, line) ? node.textContent : node.textContent?.replace(/[ \t\r\n]+/g, " ");
  }
  return out.replace(/\u00a0/g, " ");
}

/**
 * A monospace box that keeps its whitespace, of a `<div>` a line, as Monaco (vscode.dev, github.dev)
 * copies code in a browser, turned into the code block it is.
 */
function preformattedBoxes(doc: Document) {
  for (const box of doc.body.querySelectorAll<HTMLElement>("div[style]")) {
    if (!MONOSPACE.test(box.style.fontFamily) || box.style.whiteSpace !== "pre" || box.closest("pre, code")) continue;
    const lines = [...box.children];
    if (!lines.length || lines.some((line) => line.tagName !== "DIV")) continue;
    const pre = doc.createElement("pre");
    const code = doc.createElement("code");
    code.textContent = lines.map((line) => line.textContent ?? "").join("\n");
    pre.append(code);
    box.replaceWith(pre);
  }
}

export function monospaceCode(doc: Document) {
  preformattedBoxes(doc);
  const lines = [...doc.body.querySelectorAll("p")].filter((p) => !p.closest("pre, code, li, td, th") && isCodeLine(p));
  const blocks: Element[][] = [];
  for (const line of lines) {
    const block = blocks[blocks.length - 1];
    const last = block?.[block.length - 1];
    if (block && last && outer(last).nextElementSibling === outer(line)) block.push(line);
    else blocks.push([line]);
  }
  for (const block of blocks) {
    const [first] = block;
    if (!first) continue;
    const pre = doc.createElement("pre");
    const code = doc.createElement("code");
    code.textContent = block.map(lineText).join("\n");
    pre.append(code);
    outer(first).before(pre);
    for (const line of block) outer(line).remove();
  }
  for (const el of doc.body.querySelectorAll<HTMLElement>("[style]")) {
    if (!MONOSPACE.test(el.style.fontFamily) || el.closest("pre, code") || !el.textContent?.trim()) continue;
    // Around its children, so the element keeps its place: a table's cell stays in its row.
    const wrap = doc.createElement("code");
    wrap.append(...el.childNodes);
    el.append(wrap);
  }
}
