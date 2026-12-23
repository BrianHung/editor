import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { settle } from "./config";
import { correction as correctionFacet, dispatchFilter } from "./extension";
import { isHistoryTransaction, isRemoteTransaction } from "./transaction";
import { correctedKey, recordTransactions } from "./view";

// What a view's dispatch does with a transaction, above both the view and the configuration: it
// filters and corrects it, applies it, tells the listeners, and settles a reconfiguration.

/** Run `state`'s corrections on `tr`, when it is an edit of the editor's own, and mark it corrected. */
function correct(tr: Transaction, state: EditorState): Transaction {
  if (!isRemoteTransaction(tr, state) && !isHistoryTransaction(tr, state)) for (const correction of correctionFacet.get(state)) correction(tr, state);
  return tr.setMeta(correctedKey, true);
}

/**
 * `tr` through each dispatch filter, highest priority first, then each correction when it is an
 * edit of the editor's own; null when a filter drops it.
 */
export function filterDispatch(state: EditorState, tr: Transaction): Transaction | null {
  let next: Transaction | null = tr;
  for (const filter of dispatchFilter.get(state)) {
    next = filter(next, state);
    if (!next) return null;
  }
  return correct(next, state);
}

/** A view's `dispatchTransaction`: filter the transaction, apply it, record it for the listeners, show it. */
export function dispatchTransaction(this: EditorView, tr: Transaction): void {
  const state = this.state;
  const filtered = filterDispatch(state, tr);
  if (!filtered) return;
  const applied = state.applyTransaction(filtered);
  recordTransactions(this, state, applied);
  this.updateState(settle(applied.state));
}
