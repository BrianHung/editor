import { defineInputRule, defineKeymap, defineNodes, enter, indent, outdent, union } from "@editor-components/core";
import { chainCommands } from "prosemirror-commands";
import { wrappingInputRule } from "prosemirror-inputrules";
import { splitListItem as pmSplitListItem, sinkListItem } from "prosemirror-schema-list";
import { type Command, type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { forListItem, liftItem, toggleList } from "../utils/list";
import { isTaskList } from "../utils/task";

/** Whether the selection is an empty line that is a list item's own. */
const inEmptyItem = (state: EditorState) => {
  const { $from, empty } = state.selection;
  // The item's first line, not a later child of it (a toggle's body), which ProseMirror's split also declines.
  return empty && !$from.parent.content.size && $from.depth >= 2 && $from.node(-1).type === state.schema.nodes.list_item && $from.index(-1) === 0;
};
/** An empty item's line lifted out a level: out of the list from a top-level item. */
const liftEmpty: Command = (state, dispatch, view) => inEmptyItem(state) && liftItem(state, dispatch, view);
/** An empty item's line lifted out of every list it is in, as one change. */
const leaveEmpty: Command = (state, dispatch) => {
  if (!inEmptyItem(state) || !liftItem(state)) return false;
  if (!dispatch) return true;
  const tr = state.tr;
  let at = state;
  const apply = (step: Transaction) => {
    for (const s of step.steps) tr.step(s);
    at = at.apply(step);
  };
  let more = true;
  while (more) more = inEmptyItem(at) && liftItem(at, apply);
  dispatch(tr.setSelection(TextSelection.create(tr.doc, at.selection.from)).scrollIntoView());
  return true;
};
// ProseMirror's split leaves a top-level empty item to the next command; lifting it here makes the
// command whole, for a key of its own (Shift+Enter in a message box).
const splitItem = forListItem(pmSplitListItem);
const split = chainCommands(splitItem, liftEmpty);
const splitLeaving = chainCommands(leaveEmpty, splitItem);
const sink = forListItem(sinkListItem);

/** Wrap the selection in a bulleted list, lift it out of one, or turn the list it is in into one. */
export const toggleBulletList = () => toggleList("bullet_list");
/** Wrap the selection in a numbered list, lift it out of one, or turn the list it is in into one. */
export const toggleOrderedList = () => toggleList("ordered_list");
/** Options for `splitListItem`. */
export interface SplitListItemOptions {
  /** Where an empty item goes: out one level (the default, as Enter does), or out of the whole list. */
  leave?: "level" | "list";
}

/** Start the next list item at the selection, or move an empty one out a level, or out of the list (Enter). */
export const splitListItem = ({ leave = "level" }: SplitListItemOptions = {}) => (leave === "list" ? splitLeaving : split);
/** Nest the list item at the selection one level deeper (Tab). */
export const indentListItem = () => sink;
/** Move the list item at the selection one level out, or out of its list (Shift+Tab). */
export const outdentListItem = () => liftItem;

/**
 * Bulleted and numbered lists: `- `, `* ` or `1. ` as you type; Enter starts the next
 * item (on an empty item, leaves the list); Tab and Shift+Tab nest and un-nest; ⌘⇧8 and ⌘⇧7.
 */
export function defineList() {
  return union(
    // A list of only to-dos is their wrapper, not a list: each item is a to-do of its own.
    defineNodes({
      bullet_list: { content: "list_item+", group: "block", parseDOM: [{ tag: "ul", getAttrs: (dom) => !isTaskList(dom) && null }], toDOM: () => ["ul", 0] },
    }),
    defineNodes({
      ordered_list: {
        attrs: { order: { default: 1, validate: "number" } },
        content: "list_item+",
        group: "block",
        parseDOM: [{ tag: "ol", getAttrs: (dom) => !isTaskList(dom) && { order: Number.parseInt(dom.getAttribute("start") ?? "", 10) || 1 } }],
        toDOM: (node) => (node.attrs.order === 1 ? ["ol", 0] : ["ol", { start: node.attrs.order }, 0]),
      },
    }),
    defineNodes({ list_item: { content: "paragraph block*", defining: true, parseDOM: [{ tag: "li" }], toDOM: () => ["li", 0] } }),
    enter.handler(split),
    indent.handler(sink),
    outdent.handler(liftItem),
    defineKeymap({ "Mod-Shift-8": toggleBulletList(), "Mod-Shift-7": toggleOrderedList() }),
    defineInputRule(({ schema }) => [
      wrappingInputRule(/^\s*[-+*]\s$/, schema.nodes.bullet_list!),
      wrappingInputRule(
        /^(\d+)\.\s$/,
        schema.nodes.ordered_list!,
        (m) => ({ order: Number(m[1]) }),
        (m, node) => node.childCount + node.attrs.order === Number(m[1]),
      ),
    ]),
  );
}
