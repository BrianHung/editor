import { type BlockRange, blockRangeOf, deleteBlock } from "@editor-components/extensions/block-actions";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Selection, TextSelection } from "prosemirror-state";
import { BlockSelection, isBlockSelection } from "./selection";

/** The blocks a state has selected as blocks, as a `BlockRange`, or null. */
export function selectedBlocksOf(state: EditorState): BlockRange | null {
  return isBlockSelection(state.selection) ? blockRangeOf(state) : null;
}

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

/** The start of the ancestor of the block at `pos` that is a child of the node at `depth`. */
const ancestorAt = (doc: Node, pos: number, depth: number) => {
  const $pos = doc.resolve(pos);
  return $pos.depth === depth ? pos : $pos.before(depth + 1);
};

/**
 * Grow or shrink the selected blocks by one at their head, as Shift-↑ and Shift-↓ do. Past the edge
 * of a list it takes in the whole list and the block beside it.
 */
export const extendBlockSelection =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const { selection, doc } = state;
    if (!isBlockSelection(selection)) return false;
    const head = beside(doc, selection.headBlock, dir);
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

/** Select the one block above (-1) or below (1) the selected ones, as ↑ and ↓ do. */
export const moveBlockSelection =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const { selection, doc } = state;
    if (!isBlockSelection(selection)) return false;
    const last = selection.to - (selection.$to.nodeBefore?.nodeSize ?? 0);
    const edge = dir < 0 ? selection.from : last;
    const pos = beside(doc, edge, dir) ?? edge;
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

/** Delete the selected blocks, putting the cursor in the block that takes their place. */
export const deleteBlockSelection: Command = (state, dispatch) => isBlockSelection(state.selection) && deleteBlock(state, dispatch);

/**
 * Run `command` on the selected blocks' text and keep the blocks selected after, for an action that
 * acts on a text selection: Turn into, Color. Runs as it is when blocks aren't selected.
 *
 * The command is given the state with the blocks' text selected, made without applying anything
 * (plugin state is as it was), and the transaction it dispatches is the one that goes out, its meta
 * and effects with it, with the blocks it moved selected again. Asked without `dispatch`, it only
 * asks the command.
 */
export const keepBlockSelection =
  (command: Command): Command =>
  (state, dispatch, view) => {
    const before = state.selection;
    if (!isBlockSelection(before)) return command(state, dispatch, view);
    // The command runs on a state the view doesn't show, so it gets no view.
    const onText = withSelection(state, TextSelection.between(before.$from, before.$to));
    return command(
      onText,
      dispatch &&
        ((tr) => {
          const from = tr.mapping.map(before.from, 1);
          const to = tr.mapping.map(before.to, -1);
          const range = from < to ? blockRangeOf(state, TextSelection.between(tr.doc.resolve(from), tr.doc.resolve(to))) : null;
          dispatch(range ? tr.setSelection(BlockSelection.fromRange(tr.doc, range)) : tr);
        }),
    );
  };

/**
 * `state` with another selection, and no stored marks: its transactions start from them. Nothing
 * is applied, so plugin state is `state`'s.
 */
const withSelection = (state: EditorState, selection: Selection): EditorState =>
  Object.create(state, { selection: { value: selection }, storedMarks: { value: null } });
