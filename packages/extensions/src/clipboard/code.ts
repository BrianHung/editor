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
