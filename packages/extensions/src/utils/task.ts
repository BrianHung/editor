import { isDOMElement } from "@editor-components/core";
import type { Command } from "prosemirror-state";

/**
 * List items that are to-dos in HTML from elsewhere: a checkbox first in the item (GitHub, Markdown
 * renderers, Notion, this editor's copied HTML), or `role="checkbox"` (Google Docs).
 */

/** The item's checkbox input: its first child, or first in its first paragraph or label. */
const boxOf = (li: Element) => li.querySelector(":scope > input[type=checkbox], :scope > :is(p, label, span):first-child > input[type=checkbox]:first-child");

/** What a to-do's box is called in English, for people who can't see it. */
export const englishCheckbox = "Done";

/** Whether a list item is a to-do. */
export const isTaskItem = (li: Element): boolean => li.getAttribute("role") === "checkbox" || boxOf(li) !== null;

/** Whether a to-do list item is ticked. */
export const isTaskChecked = (li: Element): boolean =>
  li.getAttribute("role") === "checkbox" ? li.getAttribute("aria-checked") === "true" : !!boxOf(li)?.hasAttribute("checked");

/** Whether every item of a list is a to-do, so the list is only their wrapper. */
export const isTaskList = (list: Element): boolean => {
  const items = [...list.children].filter((child) => child.tagName === "LI");
  return items.length > 0 && items.every(isTaskItem);
};

/**
 * A to-do item's words, as an element of inline content: its first paragraph's, or its own, without
 * the checkbox (an input, or Google Docs' image of one) and without nested lists.
 */
export function taskText(li: HTMLElement): HTMLElement {
  const line = li.querySelector(":scope > p, :scope > div") ?? li;
  const text = li.ownerDocument.createElement("span");
  for (const child of line.childNodes) {
    if (isDOMElement(child) && (/^(UL|OL)$/.test(child.tagName) || child.matches("input[type=checkbox], img[aria-roledescription=checkbox]"))) continue;
    if (isDOMElement(child) && child.matches(":is(p, label, span):first-child") && child.querySelector(":scope > input[type=checkbox]")) {
      text.append(...[...child.childNodes].filter((n) => !(isDOMElement(n) && n.matches("input[type=checkbox]"))).map((n) => n.cloneNode(true)));
      continue;
    }
    text.append(child.cloneNode(true));
  }
  // The space after a checkbox (`<input> Done`) isn't the to-do's.
  const first = text.firstChild;
  if (first?.nodeType === 3) first.textContent = (first.textContent ?? "").replace(/^\s+/, "");
  return text;
}

/**
 * Tick or untick the to-do the cursor is in: a to-do block, or a to-do item of a flat list whose
 * first line holds the cursor.
 */
export const toggleChecked: Command = (state, dispatch) => {
  const { $from } = state.selection;
  const item = $from.depth >= 2 && $from.index(-1) === 0 ? $from.node(-1) : null;
  const depth = $from.parent.type.name === "checklist_item" ? $from.depth : item?.type.name === "list" && item.attrs.kind === "task" ? $from.depth - 1 : 0;
  if (!depth) return false;
  dispatch?.(state.tr.setNodeAttribute($from.before(depth), "checked", !$from.node(depth).attrs.checked));
  return true;
};
