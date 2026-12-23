import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { settle } from "./config";
import { correctTransaction } from "./correct";
import { recordTransactions } from "./view";

/**
 * A view's `dispatchTransaction`: apply the transaction as the editor records it (`correctTransaction`),
 * record it for the listeners, show it, and settle a reconfiguration.
 */
export function dispatchTransaction(this: EditorView, tr: Transaction): void {
  const state = this.state;
  const applied = state.applyTransaction(correctTransaction(state, tr));
  recordTransactions(this, state, applied);
  this.updateState(settle(applied.state));
}
