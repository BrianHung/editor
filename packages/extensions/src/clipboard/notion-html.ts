import { isDOMElement } from "@editor-components/core/internal";
import { checkboxInput } from "../utils/task";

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
