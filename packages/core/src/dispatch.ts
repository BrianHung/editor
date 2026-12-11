import type { Transaction, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { facets, facetValue } from "./facet";
import { logTransactions } from "./listen";

/*
 * How a view applies a transaction: through the extensions' dispatch filters, recorded for the
 * listeners, then shown.
 */

/**
 * The transaction a view should apply for `tr`: `tr` through every `facets.dispatchFilters` input,
 * highest priority first, or `null` when one drops it. Core's `dispatchTransaction` and `Editor.Root`
 * call it; so does a view whose state you keep yourself, before it applies the transaction.
 */
export function filterDispatch(state: EditorState, tr: Transaction): Transaction | null {
  let next: Transaction | null = tr;
  for (const filter of facetValue(state, facets.dispatchFilters)) {
    next = filter(next, state);
    if (!next) return null;
  }
  return next;
}

/**
 * A plain view's `dispatchTransaction`, as `Editor.Root` dispatches: `tr` through the dispatch filters
 * (`filterDispatch`), applied, and recorded for `transactionListeners` (`logTransactions`), then shown.
 *
 * ```ts
 * new EditorView(place, { state: createState(extension), dispatchTransaction });
 * ```
 */
export function dispatchTransaction(this: EditorView, tr: Transaction): void {
  const state = this.state;
  const filtered = filterDispatch(state, tr);
  if (!filtered) return;
  const applied = state.applyTransaction(filtered);
  logTransactions(this, state, applied);
  this.updateState(applied.state);
}
