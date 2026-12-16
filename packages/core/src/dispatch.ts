import type { Transaction, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { facets, facetValue } from "./facet";
import { historyComposition } from "./history";
import { recordTransactions } from "./listen";

// How a view applies a transaction: through the dispatch filters, recorded for the listeners, then shown.

/** `tr` through each dispatch filter, highest priority first, or null when one drops it. */
export function filterDispatch(state: EditorState, tr: Transaction): Transaction | null {
  let next: Transaction | null = tr;
  for (const filter of facetValue(state, facets.dispatchFilters)) {
    next = filter(next, state);
    if (!next) return null;
  }
  return historyComposition(next);
}

/** A view's `dispatchTransaction`: filter the transaction, apply it, log it for the listeners, show it. */
export function dispatchTransaction(this: EditorView, tr: Transaction): void {
  const state = this.state;
  const filtered = filterDispatch(state, tr);
  if (!filtered) return;
  const applied = state.applyTransaction(filtered);
  recordTransactions(this, state, applied);
  this.updateState(applied.state);
}
