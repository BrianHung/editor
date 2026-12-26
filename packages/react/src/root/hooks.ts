import {
  type ChangeDetails,
  type Compartment,
  type Content,
  type DiagnosticCode,
  type EditorMode,
  type Extension,
  setContent,
  StateEffect,
  logWarning,
  mode,
} from "@editor-components/core";
import type { AppliedDispatch } from "@editor-components/core/binding";
import type { Node } from "prosemirror-model";
import { type EditorState, Selection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useCallback, useRef, useState } from "react";
import { Swaps } from "../compartments";
import type { Dispatcher } from "../dispatcher";
import { useIsomorphicLayoutEffect, useLatest } from "@editor-components/react-internal";

/**
 * What `Editor.Root`'s `onStateChange` and `onDocChange` hear with the new value: why it changed
 * (`sourceOf` the dispatched transaction), the key behind it, the transactions that made it and the
 * state they made, and `cancel()`, which refuses them, as a change listener's does.
 */
export interface EditorChangeDetails extends ChangeDetails {
  /** The dispatched transaction first, then those plugins appended to it, as `EditorState.applyTransaction` returns them. */
  readonly transactions: readonly Transaction[];
  readonly state: EditorState;
}

/** What the app hears of each change: `Editor.Root`'s `onDocChange` and `onStateChange`. */
export interface ChangeListeners {
  onDocChange?: ((doc: Node, details: EditorChangeDetails) => void) | undefined;
  onStateChange?: ((state: EditorState, details: EditorChangeDetails) => void) | undefined;
}

/**
 * The Root's dispatch, for the view and for its own writes (a new mode, the parts' extensions and
 * compartments): `dispatcher`'s, with the app's listeners last among the change listeners, so a
 * `cancel()` there refuses the change before anything keeps it.
 */
export function useRootDispatch(dispatcher: Dispatcher, view: { readonly current: EditorView | null }, listeners: ChangeListeners) {
  const latest = useLatest(listeners);
  const onChange = useCallback((applied: AppliedDispatch, details: ChangeDetails) => {
    const { onStateChange, onDocChange } = latest.current;
    if (!onStateChange && !onDocChange) return;
    const told: EditorChangeDetails = Object.assign(details, applied);
    const before = applied.transactions[0]?.before;
    onStateChange?.(applied.state, told);
    if (!told.isCanceled && applied.state.doc !== before) onDocChange?.(applied.state.doc, told);
  }, []);
  // The view's: `this` is the view a transaction was dispatched to. The Root's own writes are made from the newest state.
  const dispatchTransaction = useCallback(
    function dispatchTransaction(this: EditorView, tr: Transaction) {
      dispatcher.dispatch(this, tr, onChange);
    },
    [dispatcher, onChange],
  );
  const dispatch = useCallback((tr: Transaction) => dispatcher.dispatch(view.current, tr, onChange), [dispatcher, view, onChange]);
  return { dispatchTransaction, dispatch };
}

/**
 * HTML content, which waits for a DOM to parse it in: a server renders the editor empty, and
 * hydrating must render what the server did. Once the editor is on the page it replaces the empty
 * document as the app's own write (`mode.markBookkeeping`), from the state the editor has, so its
 * plugins keep their state: the content is where the editor starts, not an edit to undo or suggest.
 */
export function useDeferredContent(dispatcher: Dispatcher, waiting: Content | undefined, onPage: boolean) {
  const pending = useRef(waiting);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the editor is first on the page.
  useIsomorphicLayoutEffect(() => {
    const content = pending.current;
    if (content === undefined || !onPage) return;
    pending.current = undefined;
    const state = dispatcher.newest();
    setContent(content)(state, (tr) => dispatcher.keep(state.apply(mode.markBookkeeping(tr.setSelection(Selection.atStart(tr.doc))))));
  }, [onPage]);
}

/**
 * Extensions added while the editor runs (a menu's keys, from `useExtension`), held in a
 * compartment of the Root's own, and the compartments the parts ask to hold something else
 * (`useExtension` with a compartment). Each change is a `compartment.reconfigure` the Root dispatches, before paint,
 * so a menu's keys are there before a key can come, and `onStateChange` hears it: every plugin
 * keeps its state, and the schema stays as it is.
 */
export function useAddedExtensions(extras: Compartment, dispatcher: Dispatcher, dispatch: (tr: Transaction) => void) {
  const [added, setAdded] = useState<readonly Extension[]>(NONE);
  const addExtension = useCallback((more: Extension) => {
    setAdded((list) => [...list, more]);
    // Take away this one addition: another component may have added the same extension, and keeps it.
    return () =>
      setAdded((list) => {
        const at = list.indexOf(more);
        return at < 0 ? list : [...list.slice(0, at), ...list.slice(at + 1)];
      });
  }, []);
  const [swaps] = useState(
    () =>
      new Swaps(
        () => dispatcher.newest(),
        dispatch,
        (flush) => flush(),
      ),
  );
  useIsomorphicLayoutEffect(() => {
    // Nothing added yet: the compartment already holds none.
    if (added === NONE) return;
    dispatch(StateEffect.add(dispatcher.newest().tr, extras.reconfigure([...added])));
  }, [added, dispatcher, dispatch, extras]);
  return { addExtension, swaps };
}

const NONE: readonly Extension[] = [];

/**
 * A new `mode` prop, set as a part would set it, with `mode.set`: one way to write the mode, so the
 * prop and a part that switched it never hold it apart. Dispatched as every transaction is, so
 * `onStateChange` hears it.
 */
export function useModeProp(editorMode: EditorMode, dispatcher: Dispatcher, dispatch: (tr: Transaction) => void) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new mode sets it.
  useIsomorphicLayoutEffect(() => {
    mode.set(editorMode)(dispatcher.newest(), dispatch);
  }, [editorMode]);
}

/**
 * Props a component reads once, as it mounts: a new value later (made in the render, say) is
 * ignored, which a reader can't tell, so it says so once, in development.
 */
export function useReadOnce(props: Readonly<Record<string, unknown>>, code: DiagnosticCode, message: string) {
  const [first] = useState(props);
  const warned = useRef(false);
  useIsomorphicLayoutEffect(() => {
    if (process.env.NODE_ENV === "production" || warned.current) return;
    if (Object.keys(first).every((key) => first[key] === props[key])) return;
    warned.current = true;
    logWarning(code, message);
  });
}
