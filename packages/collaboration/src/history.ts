import { addEffects, defineDispatchFilter, effectValues, type Extension, Priority, StateEffect, union, withPriority } from "@editor-components/core";
import { historyTransactions, remoteTransactions } from "@editor-components/core/internal";
import type { EditorState, Transaction } from "prosemirror-state";

/** Marks a binding's drawing of this editor's own undo or redo. */
const undone = StateEffect.define<true>();

/**
 * Whose a binding's transactions are. A CRDT binding draws another peer's change and its undo
 * manager's undo alike (`applied`), so one is this editor's undo or redo (`isUndoRedo`)
 * only while this editor's own undo manager runs it (`undoing`), and another peer's change
 * (`isRemoteTransaction`) otherwise: another editor's undo on the same document is that editor's.
 * Asked as the transaction is dispatched, the moment the undo manager says it is undoing.
 */
export function bindingTransactions(applied: (tr: Transaction) => boolean, undoing: (state: EditorState) => boolean): Extension {
  const isUndone = (tr: Transaction) => effectValues(tr, undone).at(-1) === true;
  return union(
    withPriority(
      defineDispatchFilter((tr, state) => (applied(tr) && undoing(state) ? addEffects(tr, undone.of(true)) : tr)),
      Priority.highest,
    ),
    remoteTransactions.of((tr) => applied(tr) && !isUndone(tr)),
    historyTransactions.of(isUndone),
  );
}
