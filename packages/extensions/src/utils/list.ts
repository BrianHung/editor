import { isInside } from "@editor-components/core";
import { chainCommands } from "prosemirror-commands";
import { NodeRange, type NodeType, type ResolvedPos } from "prosemirror-model";
import { findWrapping } from "prosemirror-transform";
import { liftListItem, wrapInList, wrapRangeInList } from "prosemirror-schema-list";
import type { Command, EditorState } from "prosemirror-state";
import { sharedAttrs } from "./schema";

/** Whether the selection starts in the line of an item of `list`: a block further down an item is its child. */
export const isItemOf = (state: EditorState, list: string) => {
  const { $from } = state.selection;
  return $from.depth >= 2 && $from.index(-1) === 0 && $from.node(-2).type.name === list;
};

/** A prosemirror-schema-list command for the schema's `list_item`, or false when it has none. */
export const forListItem =
  (make: typeof liftListItem): Command =>
  (state, dispatch, view) => {
    const item = state.schema.nodes.list_item;
    return !!item && make(item)(state, dispatch, view);
  };

/** Move the list item at the selection one level out, or out of its list (Shift+Tab). */
export const outdentListItem: Command = forListItem(liftListItem);

/**
 * Whether the blocks from `$from` to `$to` can be wrapped in a list of `type` with the textblock at
 * `$from` made a paragraph: `findWrapping`'s question, asked of the blocks as they would be.
 */
function canWrapAsParagraph($from: ResolvedPos, $to: ResolvedPos, type: NodeType, paragraph: NodeType): boolean {
  const range = $from.blockRange($to);
  const index = $from.index(-1);
  if (!range || !$from.node(-1).canReplaceWith(index, index + 1, paragraph)) return false;
  if (range.depth < $from.depth - 1) return !!findWrapping(range, type);
  // The textblock is one of the range's own blocks: the wrapping is found for the range with it a paragraph.
  const parent = range.parent.copy(range.parent.content.replaceChild(index, paragraph.create(null, $from.parent.content)));
  const inner = new NodeRange(parent.resolve(range.start - $from.start(range.depth)), parent.resolve(range.end - $from.start(range.depth)), 0);
  return !!findWrapping(range, type, null, inner);
}

/** Wrap the selection in a list of `type`, its first textblock made a paragraph first, as an item starts with one: a heading or a to-do. */
const wrapAsParagraph =
  (type: NodeType): Command =>
  (state, dispatch) => {
    const { paragraph } = state.schema.nodes;
    const { $from, $to } = state.selection;
    if (!paragraph || !$from.parent.isTextblock || $from.parent.type === paragraph || !canWrapAsParagraph($from, $to, type, paragraph)) return false;
    if (dispatch) {
      const tr = state.tr.setBlockType($from.pos, $from.pos, paragraph);
      const range = tr.doc.resolve(tr.mapping.map($from.pos)).blockRange(tr.doc.resolve(tr.mapping.map($to.pos)));
      if (!range || !wrapRangeInList(tr, range, type)) return false;
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** The list the selection is in, nearest first: the parent of its nearest list item. */
const nearestList = (state: EditorState) => {
  const { $from } = state.selection;
  for (let d = $from.depth - 1; d > 0; d--) if ($from.node(d + 1).type === state.schema.nodes.list_item) return { node: $from.node(d), pos: $from.before(d) };
  return null;
};

/**
 * Wrap in the list type of this name, lift out of it when the selection is already in one, or turn
 * the list it is in into one. A heading or to-do becomes the item's paragraph.
 */
export const toggleList =
  (name: string): Command =>
  (state, dispatch, view) => {
    const type = state.schema.nodes[name];
    if (!type) return false;
    const list = nearestList(state);
    if (list && list.node.type !== type && type.validContent(list.node.content)) {
      dispatch?.(state.tr.setNodeMarkup(list.pos, type, sharedAttrs(list.node, type)));
      return true;
    }
    if (isInside(state, type)) return outdentListItem(state, dispatch, view);
    return chainCommands(wrapInList(type), wrapAsParagraph(type))(state, dispatch, view);
  };
