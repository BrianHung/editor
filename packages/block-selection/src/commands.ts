import { blockRangeAt, blockRangeOf } from "@editor-components/extensions/block-actions";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Selection, TextSelection } from "prosemirror-state";
import { BlockSelection, isBlockSelection } from "./selection";

/** Select the blocks the selection is in, as Escape does: a list item rather than its paragraph. */
export const selectBlockAtCursor: Command = (state, dispatch) => {
  if (isBlockSelection(state.selection)) return false;
  const range = blockRangeOf(state);
  if (!range) return false;
  dispatch?.(state.tr.setSelection(BlockSelection.fromRange(state.doc, range)));
  return true;
};

/** The start of the sibling of the block at `pos` in `dir`, or null at the edge of their container. */
function sibling(doc: Node, pos: number, dir: -1 | 1): number | null {
  const $pos = doc.resolve(pos);
  const index = $pos.index();
  if (dir < 0) return index > 0 ? pos - $pos.parent.child(index - 1).nodeSize : null;
  return index + 1 < $pos.parent.childCount ? pos + $pos.parent.child(index).nodeSize : null;
}

/**
 * The block beside the one at `pos` in `dir`, climbing out of containers at their edge: past the
 * first item of a list is the block before the list. Null at the edge of the page or of an isolating
 * node (a table cell).
 */
function beside(doc: Node, pos: number, dir: -1 | 1): number | null {
  for (let at = pos; ; ) {
    const next = sibling(doc, at, dir);
    if (next !== null) return next;
    const $at = doc.resolve(at);
    if ($at.depth === 0 || $at.parent.type.spec.isolating) return null;
    at = $at.before();
  }
}

/** The block at `pos` as a person sees it, where it starts: an item's first paragraph stands for the item. */
const blockAt = (state: EditorState, pos: number) => blockRangeAt(state, pos)?.from ?? pos;

/** The start of the ancestor of the block at `pos` that is a child of the node at `depth`. */
const ancestorAt = (doc: Node, pos: number, depth: number) => {
  const $pos = doc.resolve(pos);
  return $pos.depth === depth ? pos : $pos.before(depth + 1);
};

/**
 * Grow or shrink the selected blocks by one at their head, as Shift-↑ and Shift-↓ do. Past the edge
 * of a list it takes in the whole list and the block beside it, and up past an item's first child
 * the whole item.
 */
export const extendBlockSelection =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const { selection, doc } = state;
    if (!isBlockSelection(selection)) return false;
    const next = beside(doc, selection.headBlock, dir);
    const head = next === null ? null : blockAt(state, next);
    if (head !== null && dispatch) {
      // Both ends at the shallower of the two levels.
      const depth = Math.min(doc.resolve(head).depth, selection.$from.depth);
      const anchor = ancestorAt(doc, selection.anchorBlock, depth);
      const to = ancestorAt(doc, head, depth);
      // Shrinking back onto the anchor's level: the head steps toward the anchor.
      dispatch(state.tr.setSelection(BlockSelection.create(doc, anchor, to)).scrollIntoView());
    }
    return true;
  };

/**
 * Select the one block above (-1) or below (1) the selected ones, as ↑ and ↓ do. Up from an item's
 * child is the item, its title and children, as `blockRangeOf` reads a title.
 */
export const moveBlockSelection =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const { selection, doc } = state;
    if (!isBlockSelection(selection)) return false;
    const last = selection.to - (selection.$to.nodeBefore?.nodeSize ?? 0);
    const edge = dir < 0 ? selection.from : last;
    const next = beside(doc, edge, dir);
    const pos = next === null ? edge : blockAt(state, next);
    dispatch?.(state.tr.setSelection(BlockSelection.create(doc, pos)).scrollIntoView());
    return true;
  };

/**
 * Select every block on the page, the second ⌘A: once the block's text is all selected (or the block
 * is empty), or while blocks are.
 */
export const selectAllBlocks: Command = (state, dispatch) => {
  const { selection, doc } = state;
  const { $from, $to } = selection;
  const wholeText =
    selection instanceof TextSelection && $from.sameParent($to) && $from.parent.isTextblock && $from.pos === $from.start() && $to.pos === $to.end();
  if (!wholeText && !isBlockSelection(selection)) return false;
  if (doc.childCount === 0) return false;
  dispatch?.(state.tr.setSelection(new BlockSelection(doc.resolve(0), doc.resolve(doc.content.size))));
  return true;
};

/** Put the cursor at the end of the block the selection grew to, as Enter does. */
export const editBlockSelection: Command = (state, dispatch) => {
  const { selection } = state;
  if (!isBlockSelection(selection)) return false;
  const end = selection.headBlock + (state.doc.nodeAt(selection.headBlock)?.nodeSize ?? 0);
  dispatch?.(state.tr.setSelection(Selection.near(state.doc.resolve(end), -1)).scrollIntoView());
  return true;
};

/**
 * Delete the selected blocks and only them, putting the cursor in the block that takes their place.
 * An item's title goes without the blocks under it, which the replace fits into the item.
 */
export const deleteBlockSelection: Command = (state, dispatch) => {
  const { selection } = state;
  if (!isBlockSelection(selection)) return false;
  if (dispatch) {
    const tr = state.tr.deleteSelection();
    const pos = Math.min(tr.mapping.map(selection.from), tr.doc.content.size);
    dispatch(tr.setSelection(Selection.near(tr.doc.resolve(pos))).scrollIntoView());
  }
  return true;
};

/**
 * Run `command` on the selected blocks and keep them selected after, for an action on their text
 * (Turn into, Color). The selection's range spans the blocks, so commands that work through
 * `selection.ranges`, as prosemirror-commands' `setBlockType` and `toggleMark` do, run on it as it
 * is; one that wraps or lifts the blocks leaves the ones it moved selected again. Runs as it is when
 * blocks aren't selected.
 */
export const keepBlockSelection =
  (command: Command): Command =>
  (state, dispatch, view) => {
    const before = state.selection;
    if (!isBlockSelection(before) || !dispatch) return command(state, dispatch, view);
    return command(
      state,
      (tr) => {
        const from = tr.mapping.map(before.from, 1);
        const to = tr.mapping.map(before.to, -1);
        if (from >= to) return dispatch(tr);
        const [$from, $to] = [tr.doc.resolve(from), tr.doc.resolve(to)];
        // The blocks the text between the ends stands for, as a list made around them; where a table
        // or a leaf at an end leaves no such range, the blocks between the ends as they are.
        const range = blockRangeOf(state, TextSelection.between($from, $to));
        const selection = range ? BlockSelection.fromRange(tr.doc, range) : BlockSelection.between($from, $to);
        dispatch(selection ? tr.setSelection(selection) : tr);
      },
      view,
    );
  };
