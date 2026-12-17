import { attrsReader, Command, Prec } from "@editor-components/core";
import { chainCommands, splitBlock } from "prosemirror-commands";
import { type AttributeSpec, type Node, NodeRange } from "prosemirror-model";
import { splitListItem as pmSplitListItem } from "prosemirror-schema-list";
import type { EditorState } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { forListItem, outdentListItem, toggleList } from "../utils/list";

export const isItem = (node: Node) => node.type === node.type.schema.nodes.list_item;

/** Whether the selection is an empty line that is a list item's own. */
const inEmptyItem = (state: EditorState) => {
  const { $from, empty } = state.selection;
  // The item's first line, not a later child of it (a toggle's body), which ProseMirror's split also declines.
  return empty && !$from.parent.content.size && $from.depth >= 2 && isItem($from.node(-1)) && $from.index(-1) === 0;
};

/** An empty item's line lifted out a level: out of the list from a top-level item. */
const liftEmpty: Command = (state, dispatch, view) => inEmptyItem(state) && outdentListItem(state, dispatch, view);

/** The lines from the cursor's to its item's end, when the cursor is in a list item. */
function itemRest(doc: Node, pos: number): NodeRange | null {
  const $pos = doc.resolve(pos);
  if ($pos.depth < 2 || !isItem($pos.node(-1))) return null;
  return new NodeRange(doc.resolve($pos.before()), doc.resolve($pos.end(-1)), $pos.depth - 1);
}

/**
 * An empty item's lines lifted out of every list it is in: each in turn to the nearest place
 * prosemirror-transform's `liftTarget` finds, until they are in no list item.
 */
const leaveEmpty: Command = (state, dispatch) => {
  const first = inEmptyItem(state) && itemRest(state.doc, state.selection.from);
  if (!first || liftTarget(first) == null) return false;
  if (dispatch) {
    const tr = state.tr;
    for (let range: NodeRange | null = first; range; range = itemRest(tr.doc, tr.selection.from)) {
      const target = liftTarget(range);
      if (target == null) break;
      tr.lift(range, target);
    }
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/**
 * Whether the selection is in a later child of a list item (a toggle's body, a line under a bullet),
 * other than an empty last one, which Enter leaves as an empty item's line does.
 */
const inItemBody = (state: EditorState) => {
  const { $from } = state.selection;
  if ($from.depth < 2 || !isItem($from.node(-1)) || $from.index(-1) === 0) return false;
  return $from.parent.content.size > 0 || $from.indexAfter(-1) < $from.node(-1).childCount;
};

// ProseMirror's split leaves a top-level empty item to the next command; lifting it here makes the
// command whole, for a key of its own (Shift+Enter in a message box). In an item's body it splits
// only the line, as in Notion, leaving the item whole: only an item's first line starts the next.
// That is the base keymap's split, but for an empty line, which its `liftEmptyBlock` would lift
// out of the item, splitting the item there.
const splitItem: Command = (state, dispatch, view) => {
  if (!inItemBody(state)) return forListItem(pmSplitListItem)(state, dispatch, view);
  const { parent } = state.selection.$from;
  return !parent.content.size && !parent.type.spec.code && splitBlock(state, dispatch, view);
};

/** Wrap the selection in a bulleted list, lift it out of one, or turn the list it is in into one: ⌘⇧8. Move it with `toggleBulletList.keys(keys)`. */
export const toggleBulletList = Command.define({
  name: "toggleBulletList",
  keys: ["Mod-Shift-8"],
  prec: Prec.default,
  fallback: toggleList("bullet_list"),
});

/** Wrap the selection in a numbered list, lift it out of one, or turn the list it is in into one: ⌘⇧7. Move it with `toggleOrderedList.keys(keys)`. */
export const toggleOrderedList = Command.define({
  name: "toggleOrderedList",
  keys: ["Mod-Shift-7"],
  prec: Prec.default,
  fallback: toggleList("ordered_list"),
});

/**
 * Start the next list item at the selection, or move an empty one out a level (Enter).
 * prosemirror-schema-list's `splitListItem` is the first half.
 */
export const continueList: Command = chainCommands(splitItem, liftEmpty);

/** Start the next list item at the selection, or take an empty one out of the whole list, as a chat box's Enter does. */
export const continueOrLeaveList: Command = chainCommands(leaveEmpty, splitItem);

export const orderedListAttrs = {
  order: { default: 1, validate: "number" },
  tight: { default: true, validate: "boolean" },
} as const satisfies Record<string, AttributeSpec>;

/** An ordered list's first number, and whether Markdown writes it `tight`, its items without blank lines between. */
export const orderedListAttrsOf = attrsReader(orderedListAttrs);
