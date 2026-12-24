import { correctTransaction, recordTransactions, settle } from "@editor-components/core/binding";
import { reactKeys } from "@handlewithcare/react-prosemirror";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useCallback, useRef, useState } from "react";

/**
 * The state of an editor the app keeps itself, for react-prosemirror's controlled
 * `<ProseMirror state={state} dispatchTransaction={dispatchTransaction}>`: each transaction applied as
 * the editor records it, recorded for the parts' listeners, and its compartments settled, as
 * `Editor.Root` does. `replace` sets a state of the app's own (a new one for an empty box).
 */
export function useOwnedState(initial: EditorState) {
  const [keys] = useState(reactKeys);
  const withKeys = useCallback((state: EditorState) => state.reconfigure({ plugins: [...state.plugins, keys] }), [keys]);
  const [state, setState] = useState(() => withKeys(initial));
  const latest = useRef(state);
  const dispatchTransaction = useCallback(function dispatchTransaction(this: EditorView, tr: Transaction) {
    const prev = latest.current;
    const applied = prev.applyTransaction(correctTransaction(prev, tr));
    if (applied.state === prev) return;
    recordTransactions(this, prev, applied);
    latest.current = settle(applied.state);
    setState(latest.current);
  }, []);
  const replace = useCallback(
    (next: EditorState) => {
      latest.current = withKeys(next);
      setState(latest.current);
    },
    [withKeys],
  );
  return { state, dispatchTransaction, replace };
}
