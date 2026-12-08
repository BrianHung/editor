/**
 * Code written as text in a monospace font, which is how Google Docs and Word hold it: a run of
 * paragraphs all in one is a code block, and monospace words in a line are inline code.
 */

const MONOSPACE = /mono|courier|consolas|menlo|monaco|source code/i;

/** Whether a text node is set in a monospace font by an element around it, up to `block`. */
function isMonospace(text: Node, block: Element) {
  for (let el = text.parentElement; el && el !== block.parentElement; el = el.parentElement)
    if (el instanceof HTMLElement && MONOSPACE.test(el.style.fontFamily)) return true;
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

export function monospaceCode(doc: Document) {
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
    // A line's own whitespace is HTML's to collapse; Word writes code's spaces as no-break ones.
    code.textContent = block.map((line) => (line.textContent ?? "").replace(/[ \t\r\n]+/g, " ").replace(/\u00a0/g, " ")).join("\n");
    pre.append(code);
    outer(first).before(pre);
    for (const line of block) outer(line).remove();
  }
  for (const el of doc.body.querySelectorAll<HTMLElement>("[style]")) {
    if (!MONOSPACE.test(el.style.fontFamily) || el.closest("pre, code") || !el.textContent?.trim()) continue;
    const wrap = doc.createElement("code");
    el.replaceWith(wrap);
    wrap.append(el);
  }
}
