import { type Command, enter, inputRule, isActive, nodeSpecs, plugins, setBlockType, union } from "@editor-components/core";
import { isDOMElement } from "@editor-components/core/internal";
import { blockType, setBlockTypeKeepingAttrs, turnInto } from "../block-types";
import { splitBlockAs } from "prosemirror-commands";
import { Plugin } from "prosemirror-state";
import { textblockRule } from "../utils/rules";
import { checkboxAttrs, checkboxImageRule, englishCheckbox, isTaskChecked, isTaskItem, taskText, todoShortcuts, toggleChecked } from "../utils/task";
import { nodeType } from "../utils/schema";
import { listTypes } from "../utils/list-types";
import { checklistAttrs, checklistAttrsOf } from "./attrs";
import { checklistMarkdown } from "./markdown";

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
          view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: !checklistAttrsOf(node).checked }));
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

export { checklistAttrsOf } from "./attrs";

/** Options for `checklist`. */
export interface ChecklistOptions {
  labels?: Partial<ChecklistLabels> | undefined;
}

/**
 * To-dos: `[] ` (or `[x] `) as you type, Enter continues them and ends them on an
 * empty one, ⌘Enter ticks, and a click on the box ticks. Each is a block of its own, not a list.
 */
export function checklist({ labels }: ChecklistOptions = {}) {
  const checkbox = labels?.checkbox ?? englishCheckbox;
  return union(
    nodeSpecs.of({
      checklist_item: {
        attrs: checklistAttrs,
        content: "inline*",
        group: "block",
        defining: true,
        parseDOM: [
          {
            tag: "div[data-node=checklist_item]",
            contentElement: (dom) => dom.querySelector("[data-slot=checklist-text]") ?? dom,
            getAttrs: (dom) => ({ checked: dom.dataset.checked === "true" }),
          },
          // A to-do list item from elsewhere: GitHub's, Markdown's, Notion's or Google Docs'. Its list
          // is only a wrapper (see `list`), so the to-do stands on its own.
          { tag: "li", priority: 60, getAttrs: (dom) => isTaskItem(dom) && { checked: isTaskChecked(dom) }, contentElement: taskText },
          checkboxImageRule,
        ],
        toDOM: (node) => [
          "div",
          { "data-node": "checklist_item", "data-checked": String(checklistAttrsOf(node).checked) },
          ["span", { ...checkboxAttrs(checklistAttrsOf(node).checked, checkbox), contenteditable: "false" }],
          ["div", { "data-slot": "checklist-text" }, 0],
        ],
      },
    }),
    enter.handler(continueTodo),
    toggleChecked.keymap,
    todoShortcuts,
    inputRule.of(({ schema }) => textblockRule(/^\[( |x|X)?\]\s$/, nodeType(schema, "checklist_item"), (m) => ({ checked: m[1] === "x" || m[1] === "X" }))),
    plugins.of(pressToTick()),
    blockType.of({
      ...listTypes.task,
      group: "list",
      node: "checklist_item",
      turnInto: turnInto(setChecklist),
      isActive: (state) => isActive(state, "checklist_item"),
    }),
    checklist.markdown,
  );
}

/** To-dos as GitHub's task list items, `- [ ] ` and `- [x] `. */
checklist.markdown = checklistMarkdown;
