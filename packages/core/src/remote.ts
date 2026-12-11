import type { EditorState, Transaction } from "prosemirror-state";
import { defineEffect, effectOf } from "./effect";
import { defineFacet, facetValue } from "./facet";

/*
 * Another peer's edits, told apart from this editor's own.
 */

/**
 * Marks a transaction as another peer's edit, for a binding that dispatches them itself:
 * `view.dispatch(addEffects(tr, remote.of(true)))`.
 */
export const remote = defineEffect<boolean>();

/**
 * Tells a collaboration binding's own transactions apart, for a binding that marks them its own way:
 * `remoteTransactions.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true)`. The binding's
 * own key, never its name: core depends on no binding.
 */
export const remoteTransactions = defineFacet<(tr: Transaction) => boolean>({ static: true, name: "remoteTransactions" });

/**
 * Whether a transaction brings in another peer's edit rather than one made here: one carrying
 * `remote.of(true)`, or one a `remoteTransactions` input recognises. `state` is any state of the
 * editor, before or after `tr`.
 *
 * A plugin that writes in `appendTransaction` (an id, a normalized attribute) skips these: the peer
 * that made the edit already wrote what it needed, and writing it again here would make every peer
 * write it differently. Don't use `addToHistory: false` for this; local edits kept out of undo carry
 * it too.
 */
export function isRemoteTransaction(tr: Transaction, state: EditorState): boolean {
  if (effectOf(tr, remote) === true) return true;
  for (const recognise of facetValue(state, remoteTransactions)) if (recognise(tr)) return true;
  return false;
}
