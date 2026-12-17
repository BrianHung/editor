import { addEffects, defineEffect, definePlugin, type Extension, Priority, union, withPriority, dispatchFilter, effectValues } from "@editor-components/core";
import { historyTransactions, remoteTransactions, skipHistory, skipsHistory } from "@editor-components/core/internal";
import { type EditorState, Plugin, type Transaction } from "prosemirror-state";

/** Marks a binding's drawing of this editor's own undo or redo. */
const undone = defineEffect<true>();

/**
 * Whose a binding's transactions are. A CRDT binding draws another peer's change and its undo
 * manager's undo alike (`applied`), so one is this editor's undo or redo (`isUndoRedo`)
 * only while this editor's own undo manager runs it (`undoing`), and another peer's change
 * (`isRemoteTransaction`) otherwise: another editor's undo on the same document is that editor's.
 * Asked as the transaction is dispatched, the moment the undo manager says it is undoing.
 *
 * What a plugin appends to a transaction kept out of the history, or to one the binding drew, is
 * kept out too, as prosemirror-history reads it. The binding's undo manager reads each transaction
 * alone (y-prosemirror takes the last one's word for the whole write), so a block id given to a block
 * an upload put in made the upload's write undoable. Marked as it is applied, before the binding's
 * plugin reads it.
 */
export function bindingTransactions(applied: (tr: Transaction) => boolean, undoing: (state: EditorState) => boolean): Extension {
  const isUndone = (tr: Transaction) => effectValues(tr, undone).at(-1) === true;
  const followsRoot = new Plugin({
    state: {
      init: () => null,
      apply(tr) {
        const root: Transaction | undefined = tr.getMeta("appendedTransaction");
        if (root && (skipsHistory(root) || applied(root))) skipHistory(tr);
        return null;
      },
    },
  });
  return union(
    withPriority(
      union(
        dispatchFilter.of((tr, state) => (applied(tr) && undoing(state) ? addEffects(tr, undone.of(true)) : tr)),
        definePlugin(followsRoot),
      ),
      Priority.highest,
    ),
    remoteTransactions.of((tr) => applied(tr) && !isUndone(tr)),
    historyTransactions.of(isUndone),
  );
}
