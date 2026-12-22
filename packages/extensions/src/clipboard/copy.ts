import { leafText } from "@editor-components/core/internal";
import { DOMSerializer, type Fragment, type Node, type ResolvedPos, type Schema, type Slice } from "prosemirror-model";
import type { ColorResolver, Palette } from "../color";
import { colorSerializer } from "../color/serializer";
import { checkboxInput } from "../utils/task";
import { flatListAttrsOf } from "../flat-list/attrs";
import { checklistAttrsOf } from "../checklist/attrs";
import { orderedListAttrsOf } from "../list/commands";

/** To-dos in a row as one `<ul>` of checkbox items, which GitHub, Markdown and Notion read. */
function todosAsList(root: DocumentFragment | HTMLElement, doc: Document) {
  for (const todo of [...root.querySelectorAll("div[data-node=checklist_item]")]) {
    const previous = todo.previousElementSibling;
    let list = previous?.matches("ul[data-slot=checklist-list]") ? previous : null;
    if (!list) {
      list = doc.createElement("ul");
      list.setAttribute("data-slot", "checklist-list");
      todo.before(list);
    }
    const li = doc.createElement("li");
    // The to-do's other attributes (a block color, its alignment) go with it, for pasting back here.
    for (const { name, value } of todo.attributes) if (name !== "data-node" && name !== "data-checked") li.setAttribute(name, value);
    li.append(checkboxInput(doc, todo.getAttribute("data-checked") === "true"), " ", ...(todo.querySelector("[data-slot=checklist-text]")?.childNodes ?? []));
    list.append(li);
    todo.remove();
  }
}

/**
 * A flat list's items as `<ul>` and `<ol>` lists, a to-do's box first in its item: one list for each
 * run of items in a row, a new one where the numbers start again. Lists of the schema's own (a
 * nested list, a toggle list) are left as they are, apart.
 */
function flatItemsAsLists(root: DocumentFragment | HTMLElement, doc: Document) {
  const made = new Set<Element>();
  for (const item of [...root.querySelectorAll("div.prosemirror-flat-list")]) {
    const kind = item.getAttribute("data-list-kind") ?? "bullet";
    // A plain item is no list: its blocks, which other apps read as they are and this editor nests again.
    if (kind === "plain") {
      const plain = doc.createElement("div");
      plain.setAttribute("data-list-kind", "plain");
      plain.append(...(item.querySelector(":scope > .list-content")?.childNodes ?? []));
      item.replaceWith(plain);
      continue;
    }
    const list = doc.createElement(kind === "ordered" ? "ol" : "ul");
    const li = doc.createElement("li");
    const order = item.getAttribute("data-list-order");
    // The list's start for other apps; the item's own number, for pasting back here.
    if (kind === "ordered" && order) {
      list.setAttribute("start", order);
      li.setAttribute("data-list-order", order);
    }
    // What the list and the checkbox don't say, for pasting back here: a toggle. A toggle's list is a
    // toggle list too, so a nested-list editor reads it as one.
    if (kind === "toggle") {
      li.setAttribute("data-list-kind", "toggle");
      list.setAttribute("data-node", "toggle_list");
    }
    if (kind === "task") li.append(checkboxInput(doc, item.hasAttribute("data-list-checked")));
    li.append(...(item.querySelector(":scope > .list-content")?.childNodes ?? []));
    list.append(li);
    item.replaceWith(list);
    made.add(list);
  }
  for (const list of made) {
    const before = list.previousElementSibling;
    if (!before || !made.has(before) || before.tagName !== list.tagName || list.hasAttribute("start")) continue;
    if (before.getAttribute("data-node") !== list.getAttribute("data-node")) continue;
    before.append(...list.childNodes);
    list.remove();
  }
}

/**
 * Marks HTML as copied from an editor of these packages, whose paste takes it as it is. ProseMirror's
 * own `data-pm-slice` doesn't say so: every ProseMirror app's copies have it.
 */
export const COPIED_FROM = "data-copied-from";

/**
 * Copied HTML in the shapes other apps read: to-dos and a flat list's items as lists, a code block's
 * language as a `language-*` class, and tables with borders. It pastes back into this editor as it was.
 */
function portable(root: DocumentFragment | HTMLElement) {
  const doc = root.ownerDocument;
  if (!doc) return;
  todosAsList(root, doc);
  flatItemsAsLists(root, doc);
  // Last, on what is first once those have made their lists.
  root.firstElementChild?.setAttribute(COPIED_FROM, "editor-components");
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
 * The serializer copying uses: the schema's own, or `colorSerializer`'s when `colors` is given, its
 * output made `portable`.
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

/** How copied plain text is written (`clipboard`'s `plainText`). */
export type PlainText = "blocks" | "lines";

/** Each line of `content` after the first in by `marker`'s width, the first after it. */
const marked = (marker: string, content: Fragment, skipped: Skipped) =>
  lines(content, skipped).map((line, i) => (i ? " ".repeat(marker.length) : marker) + line);

/** How many items an ordered list cut open at its start left out before the first one copied. */
type Skipped = Map<Node, number>;

/** A to-do's marker, as Markdown's task list writes it: `- [x] ` or `- [ ] `. */
const box = (checked: unknown) => (checked ? "- [x] " : "- [ ] ");

/**
 * The lines of `content`, a line per textblock: an item of a list, nested or flat, with its marker
 * (`- `, a to-do's `- [x] `, or its number and `. `), and the lines under it in by the marker's width.
 */
function lines(content: Fragment, skipped: Skipped, first = 1): string[] {
  const out: string[] = [];
  // The number of the next ordered item of a flat list, while a run of them goes on.
  let next = first;
  content.forEach((node) => {
    const flat = node.type.isInGroup("flatList") ? flatListAttrsOf(node) : null;
    const ordered = flat?.kind === "ordered";
    if (ordered) next = flat.order ?? next;
    if (node.type.name === "checklist_item") {
      const marker = box(checklistAttrsOf(node).checked);
      if (node.isTextblock) out.push(marker + node.textBetween(0, node.content.size, "\n", leafText));
      else out.push(...marked(marker, node.content, skipped));
    } else if (node.isTextblock || node.isLeaf) {
      out.push(node.textBetween(0, node.content.size, "\n", leafText));
    } else if (flat) {
      const marker = ordered ? `${next++}. ` : flat.kind === "task" ? box(flat.checked) : "- ";
      out.push(...marked(marker, node.content, skipped));
    } else if (node.firstChild?.type.name === "list_item") {
      const start = (node.type.name === "ordered_list" ? orderedListAttrsOf(node).order : 1) + (skipped.get(node) ?? 0);
      node.forEach((item, _, i) => {
        out.push(...marked(node.type.name === "ordered_list" ? `${start + i}. ` : "- ", item.content, skipped));
      });
    } else {
      out.push(...lines(node.content, skipped));
    }
    if (!ordered) next = 1;
  });
  return out;
}

/**
 * Copied plain text, leaves as their `leafText`: the words, blocks a blank line apart, or, as
 * `"lines"`, a line per block, list items with their markers. Part of one block is its words alone.
 * `$from`, where the slice starts in the document, numbers part of an ordered list from the first
 * item copied.
 */
export function clipboardText(slice: Slice, as: PlainText = "blocks", $from?: ResolvedPos): string {
  if (as === "blocks") return slice.content.textBetween(0, slice.content.size, "\n\n", leafText);
  // The nodes the slice is cut open in, down its start, are the document's at `$from`.
  const skipped: Skipped = new Map();
  const base = $from ? $from.depth - slice.openStart : 0;
  // Part of one block is its words: a word copied from a list item has no marker. More than that is
  // read from the innermost node holding several blocks, whose markers they take.
  let inner = slice.content;
  let around = inner;
  let aroundDepth = base;
  let depth = 0;
  for (; depth < slice.openStart && inner.childCount === 1 && !inner.firstChild?.isTextblock; depth++) {
    const node = inner.firstChild;
    if (!node) break;
    if ($from && base + depth + 1 <= $from.depth) skipped.set(node, $from.index(base + depth + 1));
    if (node.childCount > 1) {
      around = inner;
      aroundDepth = base + depth;
    }
    inner = node.content;
  }
  const only = inner.childCount === 1 ? inner.firstChild : null;
  if (only?.isTextblock)
    // Cut open, it is part of the block, without the marker a to-do (a textblock itself) would take.
    return depth < slice.openStart ? only.textBetween(0, only.content.size, "\n", leafText) : lines(inner, skipped).join("\n");
  // A flat list's items cut open at its start count on from the ordered items before them.
  let next = 1;
  if ($from && aroundDepth <= $from.depth) {
    const parent = $from.node(aroundDepth);
    for (let i = 0; i < $from.index(aroundDepth); i++) {
      const node = parent.child(i);
      const flat = node.type.isInGroup("flatList") ? flatListAttrsOf(node) : null;
      next = flat?.kind === "ordered" ? (flat.order ?? next) + 1 : 1;
    }
  }
  return lines(around, skipped, next).join("\n");
}
