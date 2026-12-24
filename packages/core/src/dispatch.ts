import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { settle } from "./config";
import { correctTransaction } from "./correct";
import { type ChangeDetails, changeDetails, decideChange, sourceOf, viewEventKey } from "./details";
import { editorError } from "./diagnostic";
import { viewEventOf } from "./events";
import { recordTransactions } from "./view";

// The one way a view applies what it is dispatched, whoever keeps its state: core's own
// `dispatchTransaction`, `Editor.Root`'s, and an app's own `<ProseMirror>` (`useEditorDispatch`).
//
// The decisions are made here, before anything is kept, rather than in a `filterTransaction`:
// ProseMirror's filter can refuse a transaction but not take one feature's change out of it, which
// a canceled change in an edit needs, and it can't tell a plugin's appended transaction from one
// dispatched, so it would hear an appended change twice. Corrections are here for the first reason.

/** What a dispatch applied: the transactions, the dispatched one first and then those plugins appended, and the state they made. */
export interface AppliedDispatch {
  readonly state: EditorState;
  readonly transactions: readonly Transaction[];
}

/** Options for `applyDispatch`. */
export interface ApplyDispatchOptions {
  /**
   * The view the transaction was dispatched to. The DOM event it is handling says why (typing is
   * `"input"`, `sourceOf`), and what is kept is recorded for its `transactionListener`s, who hear
   * it once the view shows it.
   */
  view?: EditorView | null | undefined;
  /**
   * Hears what would be kept, after the editor's change listeners and before it is kept:
   * `details.cancel()` refuses it. `Editor.Root`'s `onStateChange`.
   */
  onChange?: ((applied: AppliedDispatch, details: ChangeDetails) => void) | undefined;
}

/** Whether listeners are being told of a dispatch, which none may dispatch from. */
let deciding = false;

/**
 * Apply `tr`, dispatched to `state`, as every view does: as the editor records it
 * (`correctTransaction`), through the state's filters, heard by the change listeners
 * (`changeListener`, then `onChange`), any of whom may refuse it, and settled, so a compartment
 * reconfigured past facet values has its plugins (`settle`). Null when it was refused, by a filter
 * or a listener; the caller then keeps the state it had. Otherwise the caller shows `state`.
 */
export function applyDispatch(state: EditorState, tr: Transaction, { view, onChange }: ApplyDispatchOptions = {}): AppliedDispatch | null {
  if (deciding)
    throw editorError(
      "core/dispatch-in-listener",
      "A change listener dispatched, but the change it hears isn't applied yet. Dispatch after it, from an effect or a microtask.",
    );
  const during = view && viewEventOf(view, tr);
  if (during && tr.getMeta(viewEventKey) === undefined) tr.setMeta(viewEventKey, during);
  const corrected = correctTransaction(state, tr);
  let applied = state.applyTransaction(corrected);
  // A filter refused it.
  if (applied.state === state) return null;
  deciding = true;
  try {
    const canceled = decideChange(corrected, state, applied.state);
    if (!canceled) return null;
    if (canceled.length) applied = state.applyTransaction(corrected);
    const result: AppliedDispatch = { state: settle(applied.state), transactions: applied.transactions };
    if (onChange) {
      const details = changeDetails(sourceOf(corrected, state));
      onChange(result, details);
      if (details.isCanceled) return null;
    }
    if (view) recordTransactions(view, state, result);
    return result;
  } finally {
    deciding = false;
  }
}

/** A view's `dispatchTransaction`, for a plain `EditorView`: `applyDispatch`, then the view shows what it kept. */
export function dispatchTransaction(this: EditorView, tr: Transaction): void {
  const applied = applyDispatch(this.state, tr, { view: this });
  if (applied) this.updateState(applied.state);
}
