import { dispatchFilter, Effect, type Extension, plugins, Prec, union } from "@editor-components/core";
import { historyTransaction, remoteTransaction, skipHistory, skipsHistory } from "@editor-components/core/internal";

import { type EditorState, Plugin, type Transaction } from "prosemirror-state";

/** Marks a binding's drawing of this editor's own undo or redo. */
const undone = Effect.define<true>({ name: "undone" });

/**
 * Whose a binding's transactions are. A CRDT binding draws another peer's change and its undo
 * manager's undo alike (`applied`), so one is this editor's undo or redo (`isUndoRedo`)
 * only while this editor's own undo manager runs it (`undoing`), and another peer's change
 * (`isRemoteTransaction`) otherwise: another editor's undo on the same document is that editor's.
 * Asked as the transaction is dispatched, the moment the undo manager says it is undoing.
 *
 * A transaction the binding drew is another peer's change, the document's first load, or its undo
 * manager's own undo: none is an edit this editor's history (prosemirror-history) may take back, so
 * each is kept out of it, as y-prosemirror and @automerge/prosemirror mark theirs and
 * loro-prosemirror does not. Otherwise ⌘Z under that history would take back the shared document.
 *
 * What a plugin appends to a transaction kept out of the history, or to one the binding drew, is
 * kept out too, as prosemirror-history reads it. The binding's undo manager reads each transaction
 * alone (y-prosemirror takes the last one's word for the whole write), so a block id given to a block
 * an upload put in made the upload's write undoable. Marked as it is applied, before the binding's
 * plugin reads it.
 */
export function bindingTransactions(applied: (tr: Transaction) => boolean, undoing: (state: EditorState) => boolean): Extension {
  const isUndone = (tr: Transaction) => Effect.valuesOf(tr, undone).at(-1) === true;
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
    Prec.highest(
      union(
        dispatchFilter.of((tr, state) => {
          if (!applied(tr)) return tr;
          skipHistory(tr);
          return undoing(state) ? Effect.add(tr, undone.of(true)) : tr;
        }),
        plugins.of(followsRoot),
      ),
    ),
    remoteTransaction.of((tr) => applied(tr) && !isUndone(tr)),
    historyTransaction.of(isUndone),
  );
}
