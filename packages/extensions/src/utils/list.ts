import { chainCommands, joinTextblockBackward } from "prosemirror-commands";
import { Fragment, type Node, NodeRange, type NodeType } from "prosemirror-model";
import { findWrapping } from "prosemirror-transform";
import { liftListItem, sinkListItem, wrapInList, wrapRangeInList } from "prosemirror-schema-list";
import { type Command, type EditorState, TextSelection, type Transaction } from "prosemirror-state";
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

/** Nest the list item at the selection one level deeper: `indent`'s handler in a list (Tab). */
export const indentListItem: Command = forListItem(sinkListItem);

/**
 * Move the list item at the selection one level out, or out of its list (Shift+Tab). Items lifted
 * into a list of another kind keep their own, as Notion's do: a bullet out of a toggle stays a bullet,
 * the toggle list split around it.
 */
export const outdentListItem: Command = (state, dispatch, view) => {
  const item = state.schema.nodes.list_item;
  if (!item) return false;
  const { $from, $to } = state.selection;
  const range = $from.blockRange($to, (node) => node.firstChild?.type === item);
  const into = range && range.depth >= 2 && $from.node(range.depth - 1).type === item ? $from.node(range.depth - 2) : null;
  if (!range || !into || into.type === range.parent.type || !dispatch) return liftListItem(item)(state, dispatch, view);
  const lifted: Transaction[] = [];
  if (!liftListItem(item)(state, (tr) => void lifted.push(tr), view) || !lifted[0]) return false;
  dispatch(keepListKind(lifted[0], range.parent).scrollIntoView());
  return true;
};

/** `tr` with the items it lifted, where its selection is, split out of their new list into one like `own`. */
function keepListKind(tr: Transaction, own: Node): Transaction {
  const { $from, $to, from, to } = tr.selection;
  const depth = $from.depth - 2;
  if (depth < 0 || $from.node(depth + 1).type !== own.type.schema.nodes.list_item || $from.sharedDepth(to) < depth) return tr;
  const list = $from.node(depth);
  const first = $from.index(depth);
  const last = $to.index(depth);
  const items: Node[] = [];
  list.forEach((child) => {
    items.push(child);
  });
  const before = items.slice(0, first);
  const after = items.slice(last + 1);
  const parts = [...(before.length ? [list.copy(Fragment.from(before))] : []), own.copy(Fragment.from(items.slice(first, last + 1)))];
  if (after.length) parts.push(list.copy(Fragment.from(after)));
  // The lifted items move by the new list's opening, and the close and open of the list split before them.
  const shift = before.length ? 2 : 0;
  tr.replaceWith($from.before(depth), $from.after(depth), parts);
  return tr.setSelection(TextSelection.between(tr.doc.resolve(from + shift), tr.doc.resolve(to + shift)));
}

/**
 * Wrap the selected blocks in a list of `type`, an item each, the textblocks among them that aren't
 * paragraphs (a heading, a to-do) made paragraphs first, as an item starts with one. Fails when none
 * needs it, where `wrapInList` does the wrapping.
 */
const wrapAsParagraphs =
  (type: NodeType): Command =>
  (state, dispatch) => {
    const { paragraph } = state.schema.nodes;
    const { $from, $to } = state.selection;
    const range = $from.blockRange($to);
    if (!paragraph || !range) return false;
    const { parent, startIndex, endIndex } = range;
    let content = parent.content;
    // Where each block to make a paragraph starts, inside it.
    const starts: number[] = [];
    for (let i = startIndex, pos = range.start; i < endIndex; pos += parent.child(i++).nodeSize) {
      const child = parent.child(i);
      if (!child.isTextblock || child.type === paragraph) continue;
      if (!parent.canReplaceWith(i, i + 1, paragraph)) return false;
      content = content.replaceChild(i, paragraph.create(sharedAttrs(child, paragraph), child.content));
      starts.push(pos + 1);
    }
    if (!starts.length) return false;
    // `findWrapping`'s question, asked of the blocks as they would be.
    const start = range.$from.start(range.depth);
    const as = parent.copy(content);
    if (!findWrapping(range, type, null, new NodeRange(as.resolve(range.start - start), as.resolve(range.end - start), 0))) return false;
    if (dispatch) {
      // Each stays the size it was, so the range's positions hold.
      const tr = state.tr;
      for (const pos of starts) tr.setBlockType(pos, pos, paragraph, (node) => sharedAttrs(node, paragraph));
      const made = tr.doc.resolve(range.start).blockRange(tr.doc.resolve(range.end));
      if (!made || !wrapRangeInList(tr, made, type)) return false;
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/**
 * Wrap in the list type of this name, lift out of it when the selection is on one's line, or turn
 * the list it is in into one. Each selected block is an item, a heading or to-do made its paragraph.
 * A block further down an item is wrapped in a list of its own, under the item.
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
    return chainCommands(wrapAsParagraphs(type), wrapInList(type))(state, dispatch, view);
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
