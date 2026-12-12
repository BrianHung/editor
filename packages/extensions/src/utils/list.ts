import { chainCommands, joinTextblockBackward } from "prosemirror-commands";
import { type Node, NodeRange, type NodeType, type ResolvedPos } from "prosemirror-model";
import { findWrapping } from "prosemirror-transform";
import { liftListItem, wrapInList, wrapRangeInList } from "prosemirror-schema-list";
import { type Command, type EditorState, TextSelection } from "prosemirror-state";
import { sharedAttrs } from "./schema";

/** Whether `node` is a list that holds `list_item`s: bullets, numbers, a toggle list. */
export const holdsItems = (node: Node): boolean => {
  const item = node.type.schema.nodes.list_item;
  return !!item && node.type.contentMatch.defaultType === item;
};

/**
 * The list whose item the selection starts the line of. A block further down an item is its child,
 * not in the list.
 */
const lineList = (state: EditorState) => {
  const { $from } = state.selection;
  if ($from.depth < 2 || $from.index(-1) !== 0 || !holdsItems($from.node(-2))) return null;
  return { node: $from.node(-2), pos: $from.before(-2) };
};

/** Whether the selection starts in the line of an item of `list`. */
export const isItemOf = (state: EditorState, list: string) => lineList(state)?.node.type.name === list;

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

/**
 * Wrap in the list type of this name, lift out of it when the selection is on one's line, or turn
 * the list it is in into one. A heading or to-do becomes the item's paragraph. A block further down
 * an item is wrapped in a list of its own, under the item.
 */
export const toggleList =
  (name: string): Command =>
  (state, dispatch, view) => {
    const type = state.schema.nodes[name];
    if (!type) return false;
    const list = lineList(state);
    if (list && list.node.type !== type && type.validContent(list.node.content)) {
      dispatch?.(state.tr.setNodeMarkup(list.pos, type, sharedAttrs(list.node, type)));
      return true;
    }
    if (list?.node.type === type) return outdentListItem(state, dispatch, view);
    return chainCommands(wrapInList(type), wrapAsParagraph(type))(state, dispatch, view);
  };

/**
 * Backspace at the start of a textblock just after a list (`isList`, the list model's own test)
 * joins its text to the list's last line, as it does after any text, rather than moving it into the
 * list as an item.
 */
export const joinAfterList =
  (isList: (node: Node) => boolean): Command =>
  (state, dispatch, view) => {
    const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
    if (!$cursor || $cursor.parentOffset > 0) return false;
    const before = $cursor.node(-1).maybeChild($cursor.index(-1) - 1);
    return !!before && isList(before) && joinTextblockBackward(state, dispatch, view);
  };
