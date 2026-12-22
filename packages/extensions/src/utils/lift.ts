import { NodeRange, type ResolvedPos } from "prosemirror-model";
import { TextSelection, type Transaction } from "prosemirror-state";
import type { Command } from "@editor-components/core";
import { liftTarget } from "prosemirror-transform";

/**
 * With the cursor at the start of a line that `at` accepts, lift that line and the blocks after it
 * in their parent out of the parent, as one range.
 */
export const liftAtLineStart =
  (at: ($cursor: ResolvedPos) => boolean): Command =>
  (state, dispatch) => {
    const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
    if (!$cursor || $cursor.parentOffset > 0 || $cursor.depth < 2 || !at($cursor)) return false;
    const range = new NodeRange(state.doc.resolve($cursor.before()), state.doc.resolve($cursor.end(-1)), $cursor.depth - 1);
    const target = liftTarget(range);
    if (target == null) return false;
    dispatch?.(state.tr.lift(range, target).scrollIntoView());
    return true;
  };

/**
 * Move the textblock at `pos` to the end of the textblock ending at `end`, which is before it: made
 * that block's type first (`setBlockType`), as a block turned into one is, so a code block's
 * newlines become the schema's line breaks and what can't go there is dropped.
 */
export function joinTextblockTo(tr: Transaction, end: number, pos: number): Transaction {
  const type = tr.doc.resolve(end).parent.type;
  if (tr.doc.nodeAt(pos)?.type !== type) tr.setBlockType(pos + 1, pos + 1, type);
  const block = tr.doc.nodeAt(pos);
  if (!block) return tr;
  // The block moved on by the content put in before it.
  const at = pos + block.content.size;
  return tr.insert(end, block.content).deleteRange(at, at + block.nodeSize);
}
