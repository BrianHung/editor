import type { Markdown } from "@editor-components/markdown";
import { DOMParser, DOMSerializer, Fragment, type Node, type Schema, Slice } from "prosemirror-model";
import { isDOMElement, leafText } from "@editor-components/core";

/** What copying puts on the clipboard: `copyOf`. */
export interface Copied {
  /** The clipboard's plain text: the text alone from inside one block, Markdown across blocks, a mention as its text. */
  text: string;
  /** Its HTML: the selection drawn by the schema's `toDOM`, so it pastes into an editor of the same schema with its marks and mentions. */
  html: string;
}

/** The one textblock a fragment holds, through any wrappers around it (a list, its item), or null. */
function onlyTextblock(content: Fragment): Node | null {
  let node = content.childCount === 1 ? content.firstChild : null;
  while (node && !node.isTextblock) node = node.childCount === 1 ? node.firstChild : null;
  return node;
}

/** `content` with each inline node that reads as text (a mention) as that text, marks and all: in Markdown, it reads as it does on the page, not as HTML. */
function asText(content: Fragment): Fragment {
  const nodes: Node[] = [];
  content.forEach((node) => {
    const text = node.isInline && node.isLeaf && !node.isText ? leafText(node) : "";
    if (text && !text.includes("\n")) nodes.push(node.type.schema.text(text, node.marks));
    else nodes.push(node.isLeaf ? node : node.copy(asText(node.content)));
  });
  return Fragment.fromArray(nodes);
}

/** The plain text for `content`: see `Copied.text`. */
function plainText(content: Fragment, schema: Schema, markdown: Markdown | null): string {
  const block = onlyTextblock(content);
  if (block) return block.textBetween(0, block.content.size, "\n", leafText);
  const doc = markdown && schema.topNodeType.createAndFill(null, asText(content));
  // Without Markdown, or with nodes that don't make a document, the blocks' text.
  return doc ? markdown.serialize(doc).replace(/\n$/, "") : content.textBetween(0, content.size, "\n\n", leafText);
}

/**
 * A part drawn beside a node's content, never part of it: a code block's header, a caret, and the
 * view's own `<br>` and `<img>` after an uneditable node ending a line. A node drawn whole (a
 * mention) has `data-node`, and a line break is a `<br>`, which the view also makes uneditable.
 */
const CHROME = '[contenteditable="false"]:not([data-node], br), br.ProseMirror-trailingBreak, img.ProseMirror-separator';

/** The element of a leaf node drawn whole (a mention) that `node` is inside, if any. */
function atomAt(node: globalThis.Node, root: Element, schema: Schema): Element | null {
  const atom = (isDOMElement(node) ? node : node.parentElement)?.closest("[data-node]");
  // `data-node` is the node's name in kebab-case (`math-inline`).
  return atom && root.contains(atom) && schema.nodes[(atom.getAttribute("data-node") ?? "").replaceAll("-", "_")]?.isLeaf ? atom : null;
}

/**
 * What `range` of a document drawn in `root` (an `Editor.Content` under `Editor.Static`) reads as,
 * back in `schema`: its DOM, in copies of the elements it is inside, parsed by the schema's rules.
 * Parts that aren't content (a code block's header) are left out. Null when `range` isn't inside `root`.
 */
function sliceOf(range: Range, root: Element, schema: Schema): Slice | null {
  if (range.collapsed || !root.contains(range.commonAncestorContainer)) return null;
  // A node drawn whole (a mention) is copied whole, or, when the range is all inside it, as the text
  // read there: a part of its label parsed back would be the same node under another name.
  const start = atomAt(range.startContainer, root, schema);
  const end = atomAt(range.endContainer, root, schema);
  if (start && start === end) return new Slice(Fragment.from(schema.text(range.toString())), 0, 0);
  const whole = range.cloneRange();
  if (start) whole.setStartBefore(start);
  if (end) whole.setEndAfter(end);
  const inside = whole.commonAncestorContainer;
  let held: globalThis.Node = whole.cloneContents();
  // The elements around the selection, without their other children: in a code block, the code
  // keeps its block; in a list, the item keeps its list.
  for (let at = isDOMElement(inside) ? inside : inside.parentElement; at && at !== root; at = at.parentElement) {
    const copy = at.cloneNode(false);
    copy.appendChild(held);
    held = copy;
  }
  const holder = root.ownerDocument.createElement("div");
  holder.appendChild(held);
  for (const chrome of holder.querySelectorAll(CHROME)) chrome.remove();
  return DOMParser.fromSchema(schema).parseSlice(holder);
}

/** Options for `copyOf`. */
export interface CopyOptions {
  /** The element the document is drawn in: an `Editor.Content` under `Editor.Static`. */
  root: Element;
  /** The document's schema, which reads the copy back. */
  schema: Schema;
  /** Writes the plain text across blocks: `@editor-components/markdown`'s `markdownOf`. Without it, the blocks' text a blank line apart. */
  markdown?: Markdown | null | undefined;
}

/**
 * What copying `range` of a document drawn in `root` puts on the clipboard, or null when `range`
 * isn't inside it (a selection across several messages copies as the page's). Within one block the
 * plain text is its text, a code block's code exactly; across blocks it is written by `markdown`, or
 * is the blocks' text a blank line apart without it.
 */
export function copyOf(range: Range, { root, schema, markdown = null }: CopyOptions): Copied | null {
  const slice = sliceOf(range, root, schema);
  if (!slice?.content.size) return null;
  const holder = root.ownerDocument.createElement("div");
  holder.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(slice.content, { document: root.ownerDocument }));
  return { text: plainText(slice.content, schema, markdown), html: holder.innerHTML };
}
