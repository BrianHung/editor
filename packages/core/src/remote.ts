import type { EditorState, Transaction } from "prosemirror-state";
import { defineEffect, effectOf } from "./effect";
import { defineFacet, facetValue } from "./facet";

// Another peer's edits, told apart from this editor's own.

/** The effect that marks a transaction as another peer's edit. */
export const remoteEffect = defineEffect<true>({ set: true });

/** Tests that tell a collaboration binding's own transactions apart, by the binding's plugin key. */
export const remoteTransactions = defineFacet<(tr: Transaction) => boolean>({ name: "remoteTransactions" });

/** Whether `tr` brings in another peer's edit. `state` is any state of the editor. */
export function isRemoteTransaction(tr: Transaction, state: EditorState): boolean {
  if (effectOf(tr, remoteEffect) === true) return true;
  for (const recognise of facetValue(state, remoteTransactions)) if (recognise(tr)) return true;
  return false;
}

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
export function isHistoryTransaction(tr: Transaction, state: EditorState): boolean {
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

/** A position to find again after another peer's change: `assoc` -1 to stay after what is before it, 1 before what is after it. */
export interface KeptPosition {
  pos: number;
  assoc: -1 | 1;
}

/**
 * The positions a plugin needs found exactly after another peer's change, in `state`: a comment's
 * ends, say. A binding that can follow them (`positionFinders`) keeps them before the change comes.
 */
export const keptPositions = defineFacet<(state: EditorState) => readonly KeptPosition[]>({ name: "keptPositions" });

/**
 * A binding's way to find positions again after another peer's change, where `changedMapping`,
 * which diffs a change written as one step over the whole document, can only guess: beside a
 * repeated character it can't tell which one was typed. Given the change, it answers where a kept
 * position went, or null for one it doesn't know.
 */
export const positionFinders = defineFacet<(tr: Transaction, state: EditorState) => ((pos: number, assoc: -1 | 1) => number | null) | null>({
  name: "positionFinders",
});

/** How a binding finds positions again after `tr`, another peer's change, or null when none follows it (`positionFinders`). */
export function positionFinderOf(tr: Transaction, state: EditorState): ((pos: number, assoc: -1 | 1) => number | null) | null {
  for (const find of facetValue(state, positionFinders)) {
    const found = find(tr, state);
    if (found) return found;
  }
  return null;
}
