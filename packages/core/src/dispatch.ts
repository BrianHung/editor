import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { settle } from "./config";
import { correctTransaction } from "./correct";
import { type ChangeDetails, changeDetails, hearingChanges, sourceOf, viewEventKey } from "./details";
import { editorError } from "./diagnostic";
import { viewEventOf } from "./events";
import { recordTransactions } from "./view";

// The one way a view applies what it is dispatched, whoever keeps its state: core's own
// `dispatchTransaction`, `Editor.Root`'s, and an app's own `<ProseMirror>` (`useEditorDispatch`).
//
// The decisions are made here, before anything is kept, rather than in a `filterTransaction`:
// ProseMirror's filter can refuse a transaction but not take one feature's change out of it, which
// a canceled change needs, so each plugin asks its listeners as it applies (`isChangeCanceled`), and
// the transaction applies once. Corrections are here for the first reason.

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
 * (`correctTransaction`), through the state's filters, once, heard by the change listeners
 * (`changeListener`, which may leave a feature's change out, then `onChange`, which may refuse it),
 * and settled, so a compartment reconfigured past facet values has its plugins (`settle`). Null when
 * it was refused, by a filter or `onChange`; the caller then keeps the state it had. Otherwise the caller shows `state`.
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
  deciding = true;
  try {
    // Applied once: each plugin's `apply` tells the change listeners what it makes of its value
    // (`isChangeCanceled`) and leaves out a change one canceled.
    const applied = hearingChanges(() => state.applyTransaction(corrected));
    // A filter refused it.
    if (applied.state === state) return null;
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
