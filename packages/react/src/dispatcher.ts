import { changedMapping, logWarning } from "@editor-components/core";
import { type ApplyDispatchOptions, applyDispatch, rebaseTransaction } from "@editor-components/core/binding";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useCallback, useRef } from "react";
import { useLatest } from "@editor-components/react-internal";

/**
 * How a view whose state React keeps applies what it is dispatched: `applyDispatch` on the newest
 * state, then the new one set. The newest can be ahead of the one React last drew (a plugin view
 * dispatching as the view updates, before React draws the one before), so a transaction made from
 * an older document is rebased over what was applied since, as prosemirror-collab rebases a peer's.
 * A state the app sets itself, one this didn't make, is the newest from then on.
 */
export class Dispatcher {
  private latest: EditorState;
  /** What was applied since the state the view last drew, oldest first. */
  private applied: readonly Transaction[] = [];
  private readonly made = new WeakSet<EditorState>();

  constructor(
    private readonly set: (state: EditorState) => void,
    initial: EditorState,
  ) {
    this.latest = initial;
    this.made.add(initial);
  }

  /** The newest state: the last kept, or `shown`, the view's, where the app set that one itself. */
  newest(shown?: EditorState): EditorState {
    if (shown && !this.made.has(shown)) {
      this.latest = shown;
      this.applied = [];
      this.made.add(shown);
    } else if (shown) {
      // Drawn: nothing is made from a state before this one any more.
      const from = this.applied.findIndex((tr) => tr.before === shown.doc);
      this.applied = from < 0 ? [] : this.applied.slice(from);
    }
    return this.latest;
  }

  /**
   * Apply `dispatched`, made from the state `view` shows (or the newest, with no view), and set
   * what is kept. `onChange` hears it last and may refuse it (`applyDispatch`).
   */
  dispatch(view: EditorView | null, dispatched: Transaction, onChange?: ApplyDispatchOptions["onChange"]): void {
    const prev = this.newest(view?.state);
    const tr = dispatched.before === prev.doc ? dispatched : rebaseTransaction(dispatched, this.applied, prev);
    if (!tr) {
      if (process.env.NODE_ENV !== "production")
        logWarning(
          "react/transaction-dropped",
          "The editor dropped a transaction made from a state it has moved past, which can't be rebased: it carries a plugin's own state for that older document (an undo does), or it was made from a state older than the one the view shows.",
        );
      return;
    }
    keepNewestSelection(tr, prev);
    const applied = applyDispatch(prev, tr, { view, onChange });
    if (applied) this.keep(applied.state, applied.transactions);
  }

  /** Set `state`, the newest, reached from the one before by `transactions`; none for a state made afresh. */
  keep(state: EditorState, transactions: readonly Transaction[] = []) {
    // A state made afresh (content in place of the empty document) has nothing to rebase over.
    this.applied = transactions.length || state.doc === this.latest.doc ? [...this.applied, ...transactions] : [];
    this.latest = state;
    this.made.add(state);
    this.set(state);
  }
}

/**
 * A transaction made from the view's state, which can be older than the newest, carries that
 * state's selection and stored marks. One that leaves the selection alone keeps the newest instead,
 * so a caret the arrows just moved doesn't go back, and the newest stored marks, as it would have,
 * unless it set its own or changed the text: ⌘B on a caret stays on.
 */
function keepNewestSelection(tr: Transaction, newest: EditorState) {
  if (tr.selectionSet) return;
  const selection = newest.selection.map(tr.doc, changedMapping(tr));
  const marks = tr.storedMarksSet ? tr.storedMarks : tr.docChanged ? null : newest.storedMarks;
  if (!selection.eq(tr.selection)) tr.setSelection(selection).setStoredMarks(marks);
  else if (marks !== tr.storedMarks) tr.setStoredMarks(marks);
}

/**
 * The `dispatchTransaction` for a react-prosemirror `<ProseMirror>` whose state the app keeps:
 * `<ProseMirror state={state} dispatchTransaction={useEditorDispatch(setState)}>`. It applies each
 * transaction as `Editor.Root` does (`applyDispatch`: the mode's record of an edit, the filters, the
 * change listeners, the settling of a compartment and the record for the view's listeners), then
 * calls `setState` with what it kept. A state the app sets itself is the one the next transaction
 * applies to. The state needs react-prosemirror's `reactKeys()` among its plugins.
 */
export function useEditorDispatch(setState: (state: EditorState) => void): (this: EditorView, tr: Transaction) => void {
  const set = useLatest(setState);
  const dispatcher = useRef<Dispatcher | null>(null);
  return useCallback(function dispatchTransaction(this: EditorView, tr: Transaction) {
    dispatcher.current ??= new Dispatcher((state) => set.current(state), this.state);
    dispatcher.current.dispatch(this, tr);
  }, []);
}
