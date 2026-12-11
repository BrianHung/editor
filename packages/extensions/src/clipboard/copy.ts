import { DOMSerializer, type Fragment, type Node, type Schema, type Slice } from "prosemirror-model";
import { joinListElements } from "prosemirror-flat-list";
import { type ColorResolver, colorSerializer, type Palette } from "../color";

/**
 * Copied HTML in the shapes other apps read: to-dos as a list of checkbox items (GitHub's and
 * Markdown's, which Notion reads), a flat list's items as `<ul>` and `<ol>` lists, a code block's
 * language as a `language-*` class, and tables with borders. HTML pasted back into this editor reads
 * the same as before.
 */
function portable(root: DocumentFragment | HTMLElement) {
  const doc = root.ownerDocument ?? document;
  for (const todo of [...root.querySelectorAll("div[data-node=checklist_item]")]) {
    const previous = todo.previousElementSibling;
    const list = previous?.matches("ul[data-slot=checklist-list]") ? previous : doc.createElement("ul");
    if (list !== previous) {
      list.setAttribute("data-slot", "checklist-list");
      todo.before(list);
    }
    const li = doc.createElement("li");
    const box = doc.createElement("input");
    box.type = "checkbox";
    if (todo.getAttribute("data-checked") === "true") box.setAttribute("checked", "");
    li.append(box, " ", ...(todo.querySelector("[data-slot=checklist-text]")?.childNodes ?? []));
    list.append(li);
    todo.remove();
  }
  // A flat list's items as `<ul>` and `<ol>` lists, a to-do's box as an input first in its item.
  for (const item of [...root.querySelectorAll("div.prosemirror-flat-list")]) {
    const kind = item.getAttribute("data-list-kind") ?? "bullet";
    const list = doc.createElement(kind === "ordered" ? "ol" : "ul");
    const order = item.getAttribute("data-list-order");
    if (kind === "ordered" && order) list.setAttribute("start", order);
    const li = doc.createElement("li");
    if (kind === "toggle") li.setAttribute("data-list-kind", "toggle");
    if (kind === "task") {
      const box = doc.createElement("input");
      box.type = "checkbox";
      if (item.hasAttribute("data-list-checked")) box.setAttribute("checked", "");
      li.append(box);
    }
    li.append(...(item.querySelector(":scope > .list-content")?.childNodes ?? []));
    list.append(li);
    item.replaceWith(list);
  }
  joinListElements(root);
  for (const pre of root.querySelectorAll("pre[data-language]")) {
    const code = pre.querySelector(":scope > code");
    if (code) code.className = `language-${pre.getAttribute("data-language")}`;
  }
  for (const table of root.querySelectorAll("table")) {
    table.setAttribute("border", "1");
    if (!table.style.borderCollapse) table.style.borderCollapse = "collapse";
  }
  for (const el of root.querySelectorAll("[contenteditable]")) el.removeAttribute("contenteditable");
}

/**
 * The serializer copying uses: the schema's own, writing colors with `colors` when given (a
 * resolver, or a palette and a scheme, as `colorSerializer` takes them), then made `portable`.
 */
export function clipboardSerializer(schema: Schema, colors?: ColorResolver | { palette: Palette; scheme: "light" | "dark" }): DOMSerializer {
  const base = colors ? colorSerializer(schema, colors) : DOMSerializer.fromSchema(schema);
  return new (class extends DOMSerializer {
    override serializeFragment(...args: Parameters<DOMSerializer["serializeFragment"]>) {
      const out = base.serializeFragment(...args);
      portable(out);
      return out;
    }
  })(base.nodes, base.marks);
}

/** A textblock's words: atoms by their `leafText` (an equation's TeX, a mention's name), a line break as one. */
function inlineText(node: Node): string {
  let out = "";
  node.forEach((child) => {
    if (child.isText) out += child.text;
    else if (child.type.spec.leafText) out += child.type.spec.leafText(child);
    else if (child.type.name === "hard_break") out += "\n";
    else if (child.isLeaf) out += typeof child.attrs.alt === "string" ? child.attrs.alt : "";
    else out += inlineText(child);
  });
  return out;
}

/** Lines after the first indented by `width` spaces, so they stay under a list marker. */
const hang = (text: string, width: number) => text.replace(/\n(?=.)/g, `\n${" ".repeat(width)}`);

const isList = (node: Node) => /^(bullet_list|ordered_list|toggle_list)$/.test(node.type.name);
/** A flat list's item (prosemirror-flat-list's `flatList` group). */
const isItem = (node: Node | null) => !!node?.type.isInGroup("flatList");
/** Blocks that follow one another on the next line, not after a blank one. */
const isTight = (node: Node) => isList(node) || isItem(node) || node.type.name === "checklist_item";

function blocks(fragment: Fragment, separator = "\n\n"): string {
  let out = "";
  let previous: Node | null = null;
  // A flat list's numbered items count on from the item before them.
  let number = 0;
  fragment.forEach((node) => {
    const ordered = isItem(node) && node.attrs.kind === "ordered";
    number = !ordered ? 0 : previous && isItem(previous) && previous.attrs.kind === "ordered" ? number + 1 : (node.attrs.order ?? 1);
    const text = ordered ? flatItem(node, `${number}. `) : block(node);
    if (previous) out += isTight(previous) && isTight(node) && previous.type === node.type ? "\n" : separator;
    out += text;
    previous = node;
  });
  return out;
}

/** One list item: its first line after the marker, the rest under it. */
const item = (node: Node) => blocks(node.content, "\n");

/** A flat list's item: its marker, its first line, and the blocks under it indented past the marker (a to-do's box is part of its line, as in Markdown). */
function flatItem(node: Node, marker: string): string {
  return marker + hang(item(node), marker.startsWith("- ") ? 2 : marker.length);
}

function block(node: Node): string {
  const name = node.type.name;
  if (isItem(node)) {
    const checkbox = `- [${node.attrs.checked ? "x" : " "}] `;
    return flatItem(node, node.attrs.kind === "task" ? checkbox : "- ");
  }
  if (isList(node)) {
    const start = name === "ordered_list" ? (node.attrs.order ?? 1) : 1;
    const lines: string[] = [];
    node.forEach((child, _offset, index) => {
      const marker = name === "ordered_list" ? `${start + index}. ` : "- ";
      lines.push(marker + hang(item(child), marker.length));
    });
    return lines.join("\n");
  }
  if (name === "checklist_item") return `- [${node.attrs.checked ? "x" : " "}] ${hang(inlineText(node), 6)}`;
  if (name === "blockquote") return blocks(node.content).replace(/^/gm, "> ");
  if (name === "horizontal_rule") return "---";
  if (name === "table") {
    const rows: string[] = [];
    node.forEach((row) => {
      const cells: string[] = [];
      row.forEach((cell) => {
        cells.push(blocksOrText(cell).replace(/\s*\n\s*/g, " "));
      });
      rows.push(cells.join("\t"));
    });
    return rows.join("\n");
  }
  if (node.isTextblock) return inlineText(node);
  if (node.isLeaf) return node.type.spec.leafText?.(node) ?? (typeof node.attrs.alt === "string" ? node.attrs.alt : "");
  return blocks(node.content);
}

const blocksOrText = (node: Node) => (node.inlineContent ? inlineText(node) : blocks(node.content));

/**
 * Copied text that reads well as plain text: list items with their markers (`- `, `1. `, `- [x] `),
 * nested items indented, quotes with `> `, a table's rows as lines of tab-separated cells. Part of one
 * block is its words alone.
 */
export function clipboardText(slice: Slice): string {
  let { content, openStart } = slice;
  // Into the one block the copy is inside, but not into a list of several items, whose markers it keeps.
  for (let only = content.firstChild; openStart > 0 && only && content.childCount === 1; only = content.firstChild) {
    if (only.isTextblock || only.isLeaf || (isList(only) && only.childCount > 1)) break;
    content = only.content;
    openStart--;
  }
  const only = content.childCount === 1 ? content.firstChild : null;
  if (openStart > 0 && only?.isTextblock) return inlineText(only);
  return blocks(content);
}
