import type { EditorState, Transaction } from "prosemirror-state";
import { defineFacet, facetValue } from "./facet";

// What an undo history reads from a transaction. ProseMirror's `composition` meta carries two
// meanings, and only this module reads or sets it (`check-helpers`): the view numbers an IME's
// compositions up from 1, and prosemirror-history merges the edits that share a value, so an undo
// group of the history's own is numbered below -1, where neither the view nor the history's reset
// (-1) ever writes.

/**
 * Tests that tell undo and redo apart from other edits: prosemirror-history's (`defineHistory` adds
 * it) and a collaboration binding's own undo manager's (`defineYjsSync`, `defineLoroSync`).
 */
export const historyTransactions = defineFacet<(tr: Transaction) => boolean>({ name: "historyTransactions" });

/**
 * Whether `tr` undoes or redoes an edit made in this editor, by any history it has
 * (`historyTransactions`). Such a transaction is this editor's own, never another peer's, even
 * when a binding applies it as it applies a peer's change. `state` is any state of the editor.
 */
export function isUndoRedo(tr: Transaction, state: EditorState): boolean {
  for (const recognise of facetValue(state, historyTransactions)) if (recognise(tr)) return true;
  return false;
}

/**
 * Keep `tr` out of the undo history, as every history reads it (prosemirror-history's,
 * y-prosemirror's and the bindings' `addToHistory: false`): a selection, a view's bookkeeping, or a
 * change undo should step over. Returns the transaction.
 */
export const skipHistory = (tr: Transaction): Transaction => tr.setMeta("addToHistory", false);

/** Whether `tr` is kept out of the undo history (`skipHistory`). */
export const skipsHistory = (tr: Transaction): boolean => tr.getMeta("addToHistory") === false;

/**
 * The IME composition `tr` types text for, by the number the view gives it, or null when an IME
 * didn't make it. A limit or a review lets such text through until the composition ends.
 */
export function imeCompositionOf(tr: Transaction): number | null {
  const id: unknown = tr.getMeta("composition");
  return typeof id === "number" && id > 0 ? id : null;
}

/**
 * Put `tr` in undo group `group` (0 or more): prosemirror-history undoes the edits of one group,
 * made one after another, together, wherever each is. Returns the transaction.
 */
export const setUndoGroup = (tr: Transaction, group: number): Transaction => tr.setMeta("composition", -2 - group);

/** The undo group `setUndoGroup` put `tr` in, or null. */
export function undoGroupOf(tr: Transaction): number | null {
  const id: unknown = tr.getMeta("composition");
  return typeof id === "number" && id < -1 ? -2 - id : null;
}
