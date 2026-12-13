import { leafText } from "@editor-components/core";
import { DOMSerializer, type Schema, type Slice } from "prosemirror-model";
import { type ColorResolver, colorSerializer, type Palette } from "../color";

/** A checkbox input, ticked or not, as GitHub's task lists have it. */
function checkbox(doc: Document, checked: boolean): HTMLInputElement {
  const box = doc.createElement("input");
  box.type = "checkbox";
  if (checked) box.setAttribute("checked", "");
  return box;
}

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
    li.append(checkbox(doc, todo.getAttribute("data-checked") === "true"), " ", ...(todo.querySelector("[data-slot=checklist-text]")?.childNodes ?? []));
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
    const list = doc.createElement(kind === "ordered" ? "ol" : "ul");
    const li = doc.createElement("li");
    const order = item.getAttribute("data-list-order");
    // The list's start for other apps; the item's own number, for pasting back here.
    if (kind === "ordered" && order) {
      list.setAttribute("start", order);
      li.setAttribute("data-list-order", order);
    }
    // What the list and the checkbox don't say, for pasting back here: a toggle, and whether it is folded.
    if (kind === "toggle") li.setAttribute("data-list-kind", "toggle");
    if (item.hasAttribute("data-list-collapsed")) li.setAttribute("data-list-collapsed", "");
    if (kind === "task") li.append(checkbox(doc, item.hasAttribute("data-list-checked")));
    li.append(...(item.querySelector(":scope > .list-content")?.childNodes ?? []));
    list.append(li);
    item.replaceWith(list);
    made.add(list);
  }
  for (const list of made) {
    const before = list.previousElementSibling;
    if (!before || !made.has(before) || before.tagName !== list.tagName || list.hasAttribute("start")) continue;
    before.append(...list.childNodes);
    list.remove();
  }
}

/**
 * Copied HTML in the shapes other apps read: to-dos and a flat list's items as lists, a code block's
 * language as a `language-*` class, and tables with borders. It pastes back into this editor as it was.
 */
function portable(root: DocumentFragment | HTMLElement) {
  const doc = root.ownerDocument;
  if (!doc) return;
  todosAsList(root, doc);
  flatItemsAsLists(root, doc);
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

/** Copied plain text: the words, blocks a blank line apart, leaves as their `leafText`. */
export const clipboardText = (slice: Slice): string => slice.content.textBetween(0, slice.content.size, "\n\n", leafText);
