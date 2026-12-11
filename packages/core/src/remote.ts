import type { EditorState, Transaction } from "prosemirror-state";
import { defineEffect, effectOf } from "./effect";
import { defineFacet, facetValue } from "./facet";

// Another peer's edits, told apart from this editor's own.

/** The effect that marks a transaction as another peer's edit. */
export const remote = defineEffect<boolean>({ set: true });

/** Tests that tell a collaboration binding's own transactions apart, by the binding's plugin key. */
export const remoteTransactions = defineFacet<(tr: Transaction) => boolean>({ static: true, name: "remoteTransactions" });

/** Whether `tr` brings in another peer's edit. `state` is any state of the editor. */
export function isRemoteTransaction(tr: Transaction, state: EditorState): boolean {
  if (effectOf(tr, remote) === true) return true;
  for (const recognise of facetValue(state, remoteTransactions)) if (recognise(tr)) return true;
  return false;
}
