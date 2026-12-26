import { blockActions } from "@editor-components/extensions/block-actions";
import { folding } from "@editor-components/extensions/folding";
import type { Node } from "prosemirror-model";
import { type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { Command } from "@editor-components/core";
import { BlockSelection, isBlockSelection } from "./selection";
import type { EditorView } from "prosemirror-view";

/** Select the blocks the selection is in, as Escape does: a list item rather than its paragraph. */
export const selectBlockAtCursor: Command = (state, dispatch) => {
  if (isBlockSelection(state.selection)) return false;
  const range = blockActions.rangeOf(state);
  if (!range) return false;
  dispatch?.(state.tr.setSelection(BlockSelection.fromRange(state.doc, range)));
  return true;
};

/**
 * Clear selected blocks (a second Escape): nothing stays selected, the cursor left at
 * the start of the head block for when the text is focused again.
 */
export const clearBlockSelection: Command = (state, dispatch, view) => {
  const { selection } = state;
  if (!isBlockSelection(selection)) return false;
  if (dispatch) {
    dispatch(state.tr.setSelection(Selection.findFrom(state.doc.resolve(selection.headBlock), 1) ?? Selection.atStart(state.doc)));
    view?.dom.blur();
  }
  return true;
};

/** The start of the sibling of the block at `pos` in `dir`, or null at the edge of their container or a fixed node (a page's title). */
function sibling(doc: Node, pos: number, dir: -1 | 1): number | null {
  const $pos = doc.resolve(pos);
  const { parent } = $pos;
  const index = $pos.index() + dir;
  if (index < 0 || index >= parent.childCount || blockActions.isFixed(parent.child(index), parent)) return null;
  return dir < 0 ? pos - parent.child(index).nodeSize : pos + parent.child(index - 1).nodeSize;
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
const blockAt = (state: EditorState, pos: number) => blockActions.rangeAt(state, pos)?.from ?? pos;

/** The start of the ancestor of the block at `pos` that is a child of the node at `depth`. */
const ancestorAt = (doc: Node, pos: number, depth: number) => {
  const $pos = doc.resolve(pos);
  return $pos.depth === depth ? pos : $pos.before(depth + 1);
};

/**
 * The blocks from the one at `origin` to the one at `head`, both ends lifted to their shared level;
 * but a head above the origin keeps its own level, so the blocks run from it in reading order,
 * growing up into an open list or toggle a line at a time rather than taking in its whole item.
 */
function span(doc: Node, origin: number, head: number): BlockSelection {
  const [a, b] = origin <= head ? [origin, head] : [head, origin];
  const depth = doc.resolve(a).sharedDepth(b);
  const last = ancestorAt(doc, b, depth);
  const from = head < origin ? head : ancestorAt(doc, a, depth);
  const $from = doc.resolve(from);
  const $to = doc.resolve(last + (doc.nodeAt(last)?.nodeSize ?? 0));
  return origin <= head ? new BlockSelection($from, $to, origin) : new BlockSelection($to, $from, origin);
}

/**
 * The block after (1) or before (-1) the one at `pos` in reading order, into it and out of it: after
 * an item's title is its first child. Not into a folded toggle, whose body no one sees, or an
 * isolating node (a table).
 */
function nextInOrder(state: EditorState, pos: number, dir: -1 | 1): number | null {
  const { doc } = state;
  let at = pos;
  if (dir > 0) {
    let node = doc.nodeAt(pos);
    while (node && !node.isTextblock && !node.isAtom && node.firstChild?.isBlock && !node.type.spec.isolating && !folding.isFolded(state, at)) {
      at += 1;
      node = node.firstChild;
    }
    at += node?.nodeSize ?? 0;
  }
  const found = Selection.findFrom(doc.resolve(at), dir);
  if (!found) return null;
  return blockAt(state, found instanceof NodeSelection ? found.from : found.$from.before());
}

/**
 * The last block a reader sees in the block at `pos`, which Shift-↑ from below steps to first: down
 * through its last children, but not into a folded toggle or an isolating node (a table, a column);
 * the block itself when it shows nothing below its first line.
 */
function lastShownIn(state: EditorState, pos: number): number {
  let at = pos;
  for (let node = state.doc.nodeAt(at); node && !node.isTextblock && !node.isAtom && node.lastChild?.isBlock; ) {
    if (node.type.spec.isolating || folding.isFolded(state, at)) break;
    at += node.nodeSize - 1 - node.lastChild.nodeSize;
    node = node.lastChild;
  }
  return blockAt(state, at);
}

/**
 * Grow or shrink the selected blocks by one at their head, as Shift-↑ and Shift-↓ do. Past the edge
 * of a list it takes in the whole list and the block beside it, and up past an item's first child
 * the whole item. Up into an open list or toggle above, it steps through its lines from the last.
 * Shrinking retraces the blocks it grew over, back to the one it started from.
 */
export const extendBlockSelection =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const { selection, doc } = state;
    if (!isBlockSelection(selection)) return false;
    const { origin, headBlock } = selection;
    let next: BlockSelection | null = null;
    if (headBlock !== origin && Math.sign(origin - headBlock) === dir) {
      // Toward the origin: block by block in reading order until fewer are selected.
      for (let at: number | null = headBlock; at !== null && !next; ) {
        at = nextInOrder(state, at, dir);
        if (at === null) break;
        if (dir > 0 ? at >= origin : at <= origin) at = origin;
        const step = span(doc, origin, at);
        if (step.anchor !== selection.anchor || step.head !== selection.head || at === origin) next = step;
      }
    } else {
      const last = selection.to - (selection.$to.nodeBefore?.nodeSize ?? 0);
      const beyond = beside(doc, dir < 0 ? selection.from : last, dir);
      if (beyond !== null) next = span(doc, origin, dir < 0 ? lastShownIn(state, beyond) : blockAt(state, beyond));
    }
    if (next && dispatch) dispatch(state.tr.setSelection(next).scrollIntoView());
    return true;
  };

/**
 * Select the one block above (-1) or below (1) the selected ones, as ↑ and ↓ do. Up from an item's
 * child is the item, its title and children, as `blockActions.rangeOf` reads a title.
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
  const all = withoutFixed(new BlockSelection(doc.resolve(0), doc.resolve(doc.content.size)));
  if (!all) return false;
  dispatch?.(state.tr.setSelection(all));
  return true;
};

/**
 * `selection` without the fixed blocks it starts with (a page's title), which no block selection
 * takes, so Backspace can't erase them; null when they are all it has.
 */
export function withoutFixed(selection: BlockSelection): BlockSelection | null {
  const { $from, $to, anchor, head } = selection;
  // Fixed blocks lead their parent, so one that starts inside a block has none.
  if (!$from.sameParent($to)) return selection;
  const { parent, doc } = $from;
  let from = $from.pos;
  for (let i = $from.index(); i < $to.index() && blockActions.isFixed(parent.child(i), parent); i++) from += parent.child(i).nodeSize;
  if (from === $from.pos) return selection;
  if (from === $to.pos) return null;
  return head > anchor ? new BlockSelection(doc.resolve(from), $to) : new BlockSelection($to, doc.resolve(from));
}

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
    // Blocks that are all a column holds go with the column (`blockActions.deletionRange`).
    const whole = blockActions.deletionRange(state.doc, selection.from, selection.to);
    const tr = whole.from === selection.from ? state.tr.deleteSelection() : state.tr.delete(whole.from, whole.to);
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
        const range = blockActions.rangeOf(state, TextSelection.between($from, $to));
        const selection = range ? BlockSelection.fromRange(tr.doc, range) : BlockSelection.between($from, $to);
        dispatch(selection ? tr.setSelection(selection) : tr);
      },
      view,
    );
  };

/**
 * Text to type into, for input the keys don't see: an IME composition, or a change Android's
 * keyboard makes to the DOM itself. Either would rewrite the hidden text under the selected blocks
 * (prosemirror-view reads a change across blocks as a plain replace, without `handleTextInput`). So
 * the selection becomes a cursor first: with `typingReplaces`, in an empty block in place of the
 * selected ones; else at the end of the last, where the text goes after them.
 */
export function cursorForInput(view: EditorView, replace: boolean) {
  const { state } = view;
  const { selection } = state;
  if (!isBlockSelection(selection)) return;
  const tr = state.tr;
  const type = selection.$from.parent.contentMatchAt(selection.$from.index()).defaultType;
  if (replace && type?.isTextblock) {
    tr.replaceWith(selection.from, selection.to, type.create());
    tr.setSelection(TextSelection.create(tr.doc, selection.from + 1));
  } else tr.setSelection(Selection.near(selection.$to, -1));
  view.dispatch(tr.scrollIntoView());
}

/**
 * Guard selected blocks against the input keys don't see, `compositionstart` and `beforeinput`,
 * heard on the text in the capture phase; returns the removal.
 */
export function guardInput(view: EditorView, typingReplaces: boolean): () => void {
  const compositionstart = () => cursorForInput(view, typingReplaces);
  const beforeinput = (event: InputEvent) => {
    if (!isBlockSelection(view.state.selection) || event.isComposing) return;
    const { inputType } = event;
    if (inputType.startsWith("delete") && inputType !== "deleteByCut" && inputType !== "deleteByDrag") {
      event.preventDefault();
      event.stopImmediatePropagation();
      deleteBlockSelection(view.state, view.dispatch);
    } else if (inputType.startsWith("insert")) {
      if (typingReplaces) return cursorForInput(view, true);
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  view.dom.addEventListener("compositionstart", compositionstart, true);
  view.dom.addEventListener("beforeinput", beforeinput, true);
  return () => {
    view.dom.removeEventListener("compositionstart", compositionstart, true);
    view.dom.removeEventListener("beforeinput", beforeinput, true);
  };
}
