import {
  addEffects,
  defineEffect,
  effectOf,
  type Extension,
  facets,
  historyTransactions,
  Priority,
  remoteTransactions,
  union,
  withPriority,
} from "@editor-components/core";
import type { EditorState, Transaction } from "prosemirror-state";

/** Marks a binding's drawing of this editor's own undo or redo. */
const undone = defineEffect<true>({ set: true });

/**
 * Whose a binding's transactions are. A CRDT binding draws another peer's change and its undo
 * manager's undo alike (`applied`), so one is this editor's undo or redo (`isHistoryTransaction`)
 * only while this editor's own undo manager runs it (`undoing`), and another peer's change
 * (`isRemoteTransaction`) otherwise: another editor's undo on the same document is that editor's.
 * Asked as the transaction is dispatched, the moment the undo manager says it is undoing.
 */
export function bindingTransactions(applied: (tr: Transaction) => boolean, undoing: (state: EditorState) => boolean): Extension<never, never> {
  const isUndone = (tr: Transaction) => effectOf(tr, undone) === true;
  return union(
    withPriority(
      facets.dispatchFilters.of((tr, state) => (applied(tr) && undoing(state) ? addEffects(tr, undone.of(true)) : tr)),
      Priority.highest,
    ),
    remoteTransactions.of((tr) => applied(tr) && !isUndone(tr)),
    historyTransactions.of(isUndone),
  );
}
