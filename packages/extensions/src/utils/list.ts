import { isInside } from "@editor-components/core";
import { chainCommands } from "prosemirror-commands";
import type { NodeType } from "prosemirror-model";
import { liftListItem, wrapInList, wrapRangeInList } from "prosemirror-schema-list";
import type { Command, EditorState } from "prosemirror-state";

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

/** Move the list item at the selection one level out, or out of its list. */
export const liftItem = forListItem(liftListItem);

/**
 * Wrap the selection in a list of `type`, its first textblock made a paragraph first, as an item
 * starts with one: a heading or a to-do. One transform, so a dry run asks the wrapping of the
 * paragraph it would be.
 */
const wrapAsParagraph =
  (type: NodeType): Command =>
  (state, dispatch) => {
    const { paragraph } = state.schema.nodes;
    const { $from, $to } = state.selection;
    if (!paragraph || !$from.parent.isTextblock || $from.parent.type === paragraph) return false;
    const tr = state.tr.setBlockType($from.pos, $from.pos, paragraph);
    const range = tr.doc.resolve(tr.mapping.map($from.pos)).blockRange(tr.doc.resolve(tr.mapping.map($to.pos)));
    if (!range || !wrapRangeInList(dispatch ? tr : null, range, type)) return false;
    dispatch?.(tr.scrollIntoView());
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
      dispatch?.(state.tr.setNodeMarkup(list.pos, type));
      return true;
    }
    if (isInside(state, type)) return liftItem(state, dispatch, view);
    return chainCommands(wrapInList(type), wrapAsParagraph(type))(state, dispatch, view);
  };
