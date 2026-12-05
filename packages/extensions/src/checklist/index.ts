import { defineInputRule, defineKeymap, defineNodes, definePlugin, setBlockType, union } from "@editor-components/core";
import { splitBlockAs } from "prosemirror-commands";
import { type Command, Plugin } from "prosemirror-state";
import { textblockRule } from "../utils/rules";

/** Enter in a to-do starts the next one, unticked; on an empty to-do, ends the list (a paragraph). */
const enter: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const type = state.schema.nodes.checklist_item;
  if (!type || $from.parent.type !== type || !empty) return false;
  if ($from.parent.content.size === 0) return setBlockType("paragraph")(state, dispatch);
  return splitBlockAs(() => ({ type, attrs: { checked: false } }))(state, dispatch);
};

/** Tick or untick the to-do the cursor is in. */
const tick: Command = (state, dispatch) => {
  const { $from } = state.selection;
  if ($from.parent.type.name !== "checklist_item") return false;
  dispatch?.(state.tr.setNodeMarkup($from.before(), undefined, { ...$from.parent.attrs, checked: !$from.parent.attrs.checked }));
  return true;
};

/** A click on a to-do's box ticks it, in an editor that can be edited. */
const clickToTick = () =>
  new Plugin({
    props: {
      handleClickOn(view, _pos, node, nodePos, event) {
        if (!view.editable || node.type.name !== "checklist_item" || !(event.target instanceof HTMLElement) || !event.target.closest("[data-checklist-box]"))
          return false;
        view.dispatch(view.state.tr.setNodeMarkup(nodePos, undefined, { ...node.attrs, checked: !node.attrs.checked }));
        return true;
      },
    },
  });

/** Tick or untick the to-do the cursor is in (⌘Enter). */
export const toggleChecked = () => tick;
/** Make the selected textblocks to-dos. */
export const setChecklist = () => setBlockType("checklist_item");

/**
 * To-dos, as in Notion: `[] ` (or `[x] `) as you type, Enter continues them and ends them on an
 * empty one, ⌘Enter ticks, and a click on the box ticks. Each is a block of its own, not a list.
 */
export function defineChecklist() {
  return union(
    defineNodes({
      checklist_item: {
        attrs: { checked: { default: false, validate: "boolean" } },
        content: "inline*",
        group: "block",
        defining: true,
        parseDOM: [{ tag: "div[data-checklist]", contentElement: "[data-checklist-text]", getAttrs: (dom) => ({ checked: dom.dataset.checked === "true" }) }],
        toDOM: (node) => [
          "div",
          { "data-checklist": "", "data-checked": String(!!node.attrs.checked) },
          [
            "span",
            {
              "data-checklist-box": "",
              contenteditable: "false",
              role: "checkbox",
              "aria-checked": String(!!node.attrs.checked),
              "aria-label": "Done",
              // Ticked from the keyboard on its line; the box itself isn't a tab stop, as Tab stays in the text.
              "aria-keyshortcuts": "Meta+Enter Control+Enter",
            },
          ],
          ["div", { "data-checklist-text": "" }, 0],
        ],
      },
    }),
    defineKeymap({ Enter: enter, "Mod-Enter": tick }),
    defineInputRule(({ schema }) => textblockRule(/^\[( |x)?\]\s$/, schema.nodes.checklist_item!, (m) => ({ checked: m[1] === "x" }))),
    definePlugin(clickToTick()),
  );
}
