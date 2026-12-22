import { attrsReader, Command, phrases, plugins, Prec } from "@editor-components/core";
import { ariaKeyShortcuts, isDOMElement, translate } from "@editor-components/core/internal";
import { Plugin } from "prosemirror-state";
import { type AttributeSpec, DOMSerializer, type Node, type TagParseRule } from "prosemirror-model";
import { blockOfFirstLine } from "./schema";
import { flatListAttrsOf } from "../flat-list/attrs";

/** A to-do's attributes. */
export const checklistAttrs = { checked: { default: false, validate: "boolean" } } as const satisfies Record<string, AttributeSpec>;

export const checklistAttrsOf = attrsReader(checklistAttrs);

/*
 * List items that are to-dos in HTML from elsewhere: a checkbox first in the item (GitHub, Markdown
 * renderers, Notion, this editor's copied HTML), or `role="checkbox"` (Google Docs).
 */

/** The item's checkbox input: its first child, or first in its first paragraph or label. */
const boxOf = (li: Element) => li.querySelector(":scope > input[type=checkbox], :scope > :is(p, label, span):first-child > input[type=checkbox]:first-child");

/** What a to-do's box is called, for people who can't see it: a phrase, as `toDOM` writes it in HTML. */
export const checkboxName = "Done";

/**
 * Where the editor's `phrases` translate "Done", a node view drawing `name` as its `toDOM` does
 * with its to-do box so named: `toDOM` has no state to translate with. Any change to the node's
 * markup draws it again. In English there is no node view: `toDOM` already says it.
 */
export const namedBoxes = (name: string) =>
  plugins.compute([phrases], (ctx) => {
    const said = translate(ctx.facet(phrases), checkboxName, []);
    if (said === checkboxName) return [];
    return new Plugin({
      props: {
        nodeViews: {
          [name]: (node, view) => {
            const { dom, contentDOM } = DOMSerializer.renderSpec(view.dom.ownerDocument, node.type.spec.toDOM?.(node) ?? ["div", 0]);
            if (isDOMElement(dom))
              for (const box of dom.querySelectorAll("[data-slot=checklist-box]")) if (!contentDOM?.contains(box)) box.setAttribute("aria-label", said);
            let current: Node = node;
            return {
              dom,
              contentDOM: contentDOM ?? null,
              update: (next: Node) => {
                if (!next.sameMarkup(current)) return false;
                current = next;
                return true;
              },
            };
          },
        },
      },
    });
  });

/** Whether a list item is a to-do. */
export const isTaskItem = (li: Element): boolean => li.getAttribute("role") === "checkbox" || boxOf(li) !== null;

/** Whether a to-do list item is ticked. */
export const isTaskChecked = (li: Element): boolean =>
  li.getAttribute("role") === "checkbox" ? li.getAttribute("aria-checked") === "true" : !!boxOf(li)?.hasAttribute("checked");

/**
 * Whether a list starts with a to-do, so the list is only a wrapper: a list made from it would
 * start with an empty item. Items after the to-dos open a list of their own.
 */
export const isTaskList = (list: Element): boolean => {
  const first = [...list.children].find((child) => child.tagName === "LI");
  return !!first && isTaskItem(first);
};

/**
 * A to-do item as the to-do's content: its first line's words without the checkbox (an input, or
 * Google Docs' image of one), then the item's other blocks. A to-do holds one line, so the parser
 * places those blocks, nested lists and later paragraphs, after it.
 */
export function taskText(li: HTMLElement): HTMLElement {
  const line = li.querySelector(":scope > p, :scope > div") ?? li;
  const text = li.ownerDocument.createElement("span");
  const isBox = (node: ChildNode) => isDOMElement(node) && node.matches("input[type=checkbox], img[aria-roledescription=checkbox]");
  for (const child of line.childNodes) {
    if (isBox(child)) continue;
    if (isDOMElement(child) && child.matches(":is(p, label, span):first-child") && child.querySelector(":scope > input[type=checkbox]")) {
      text.append(...[...child.childNodes].filter((n) => !isBox(n)).map((n) => n.cloneNode(true)));
      continue;
    }
    text.append(child.cloneNode(true));
  }
  // The space after a checkbox (`<input> Done`) isn't the to-do's.
  const first = text.firstChild;
  if (first?.nodeType === 3) first.textContent = (first.textContent ?? "").replace(/^\s+/, "");
  if (line !== li) for (const child of li.childNodes) if (child !== line && !isBox(child)) text.append(child.cloneNode(true));
  return text;
}

/** A to-do's box drawn as an image, as Google Docs draws it: left out, as the to-do says whether it is ticked. */
export const checkboxImageRule: TagParseRule = { tag: "img[aria-roledescription=checkbox]", priority: 70, ignore: true };

/** Tick or untick the to-do the cursor is in. */
const tickAtCursor: Command = (state, dispatch) => {
  const { $from } = state.selection;
  const item = blockOfFirstLine($from);
  const depth =
    $from.parent.type.name === "checklist_item" ? $from.depth : item?.type.name === "list" && flatListAttrsOf(item).kind === "task" ? $from.depth - 1 : 0;
  if (!depth) return false;
  // A to-do block's `checked` and a flat to-do's are one attribute, of one type.
  dispatch?.(state.tr.setNodeAttribute($from.before(depth), "checked", !checklistAttrsOf($from.node(depth)).checked));
  return true;
};

/**
 * Tick or untick the to-do the cursor is in: a to-do block, or a to-do item of a flat list whose
 * first line holds the cursor. ⌘Enter; move it with `checklist.toggleChecked.keys(keys)`.
 */
export const toggleChecked = Command.define({ name: "toggleChecked", keys: ["Mod-Enter"], prec: Prec.default, fallback: tickAtCursor });

/** The editable's `aria-keyshortcuts` while the cursor is on a to-do's line: the keys `checklist.toggleChecked` is bound to. */
export const todoShortcuts = plugins.of(
  new Plugin({
    props: {
      attributes: (state): Record<string, string> => {
        const keys = state.selection.empty && tickAtCursor(state) ? Command.keysOf(state, toggleChecked) : [];
        return keys.length ? { "aria-keyshortcuts": ariaKeyShortcuts(keys) } : {};
      },
    },
  }),
);

/** A checkbox input, ticked or not, as GitHub's task lists have it: what to-dos are in HTML. */
export function checkboxInput(doc: Document, checked: boolean): HTMLInputElement {
  const box = doc.createElement("input");
  box.type = "checkbox";
  if (checked) box.setAttribute("checked", "");
  return box;
}

/** The attributes of a to-do's box as the editor draws it: a checkbox for assistive tech, ticked from the keyboard on its line. */
export const checkboxAttrs = (checked: boolean, label: string): Record<string, string> => ({
  "data-slot": "checklist-box",
  role: "checkbox",
  "aria-checked": String(checked),
  "aria-label": label,
  // Focusable, but not a tab stop, as Tab stays in the text, where its keys are (`todoShortcuts`).
  tabindex: "-1",
});
