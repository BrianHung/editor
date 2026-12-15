import { defineInputRule, defineKeymap, defineNodes, definePlugin, enter, isActive, setBlockType, union, isDOMElement } from "@editor-components/core";
import { blockTypes, setBlockTypeKeepingAttrs, turnInto } from "../block-types";
import { splitBlockAs } from "prosemirror-commands";
import { type Command, Plugin } from "prosemirror-state";
import { textblockRule } from "../utils/rules";
import { englishCheckbox, isTaskChecked, isTaskItem, taskText, toggleChecked } from "../utils/task";
import { nodeType } from "../utils/schema";

/**
 * Enter in a to-do starts the next one, unticked, over a selection too (which it deletes first); with
 * a cursor at its start, an empty one goes above and the to-do keeps its tick; on an empty to-do, it
 * ends the list (a paragraph).
 */
const continueTodo: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const type = state.schema.nodes.checklist_item;
  if (!type || $from.parent.type !== type) return false;
  if (empty && $from.parent.content.size === 0) return setBlockType("paragraph")(state, dispatch);
  if (empty && $from.parentOffset === 0) {
    dispatch?.(state.tr.insert($from.before(), type.create()).scrollIntoView());
    return true;
  }
  return splitBlockAs(() => ({ type, attrs: { checked: false } }))(state, dispatch);
};

/**
 * Pressing a to-do's box ticks it, in an editor that can be edited. It acts on mousedown and keeps
 * the default from happening, so the text keeps its focus and cursor, and a quick second press
 * (which ProseMirror would count as a double click) ticks it back.
 */
const pressToTick = () =>
  new Plugin({
    props: {
      handleDOMEvents: {
        mousedown(view, event) {
          if (!view.editable || event.button !== 0 || !isDOMElement(event.target)) return false;
          const box = event.target.closest("[data-slot=checklist-box]");
          if (!box || !view.dom.contains(box)) return false;
          // The to-do's text is its content, so a position in it resolves to the to-do.
          const text = box.parentElement?.querySelector("[data-slot=checklist-text]");
          if (!text) return false;
          const $pos = view.state.doc.resolve(view.posAtDOM(text, 0));
          const node = $pos.parent;
          if (node.type.name !== "checklist_item") return false;
          const pos = $pos.before();
          event.preventDefault();
          view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: !node.attrs.checked }));
          return true;
        },
      },
    },
  });

export { toggleChecked };
/** Make the selected textblocks to-dos. */
export const setChecklist: Command = setBlockTypeKeepingAttrs("checklist_item");

/** Words a to-do's box has, for people who can't see it. */
export interface ChecklistLabels {
  /** The box's name, read with whether it is ticked. Default "Done". */
  checkbox: string;
}

/** Options for `defineChecklist`. */
export interface ChecklistOptions {
  labels?: Partial<ChecklistLabels>;
}

/**
 * To-dos: `[] ` (or `[x] `) as you type, Enter continues them and ends them on an
 * empty one, ⌘Enter ticks, and a click on the box ticks. Each is a block of its own, not a list.
 */
export function defineChecklist({ labels }: ChecklistOptions = {}) {
  const checkbox = labels?.checkbox ?? englishCheckbox;
  return union(
    defineNodes({
      checklist_item: {
        attrs: { checked: { default: false, validate: "boolean" } },
        content: "inline*",
        group: "block",
        defining: true,
        parseDOM: [
          {
            tag: "div[data-node=checklist_item]",
            contentElement: "[data-slot=checklist-text]",
            getAttrs: (dom) => ({ checked: dom.dataset.checked === "true" }),
          },
          // A to-do list item from elsewhere: GitHub's, Markdown's, Notion's or Google Docs'. Its list
          // is only a wrapper (see `defineList`), so the to-do stands on its own.
          { tag: "li", priority: 60, getAttrs: (dom) => isTaskItem(dom) && { checked: isTaskChecked(dom) }, contentElement: taskText },
          // Google Docs draws a to-do's box as an image.
          { tag: "img[aria-roledescription=checkbox]", priority: 70, ignore: true },
        ],
        toDOM: (node) => [
          "div",
          { "data-node": "checklist_item", "data-checked": String(!!node.attrs.checked) },
          [
            "span",
            {
              "data-slot": "checklist-box",
              contenteditable: "false",
              role: "checkbox",
              "aria-checked": String(!!node.attrs.checked),
              "aria-label": checkbox,
              // Ticked from the keyboard on its line: focusable, but not a tab stop, as Tab stays in the text.
              tabindex: "-1",
              "aria-keyshortcuts": "Meta+Enter Control+Enter",
            },
          ],
          ["div", { "data-slot": "checklist-text" }, 0],
        ],
      },
    }),
    enter.handler(continueTodo),
    defineKeymap({ "Mod-Enter": toggleChecked }),
    defineInputRule(({ schema }) => textblockRule(/^\[( |x)?\]\s$/, nodeType(schema, "checklist_item"), (m) => ({ checked: m[1] === "x" }))),
    definePlugin(pressToTick()),
    blockTypes.of({
      id: "to-do-list",
      title: "To-do list",
      description: "Track tasks with a to-do list.",
      group: "list",
      keywords: ["todo", "checkbox", "task"],
      icon: "todoList",
      markdown: "[]",
      node: "checklist_item",
      turnInto: turnInto(setChecklist),
      isActive: (state) => isActive(state, "checklist_item"),
    }),
  );
}
