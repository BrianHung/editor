import {
  type Compartment,
  type Content,
  type DiagnosticCode,
  type EditorMode,
  type Extension,
  setContent,
  union,
  changedMapping,
  logWarning,
  mode,
} from "@editor-components/core";
import { correctTransaction, rebaseTransaction, recordTransactions, resolveExtension, settle } from "@editor-components/core/binding";
import type { Node } from "prosemirror-model";
import { type EditorState, type Plugin, Selection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useCallback, useMemo, useRef, useState } from "react";
import type { createEditorStore } from "../context";
import { useIsomorphicLayoutEffect, useLatest } from "../hooks";

/**
 * What each compartment is asked to hold where it isn't what the tree gives it (`useCompartment`),
 * latest last: when the latest asker goes, the one before it holds it again. `Editor.Root` and
 * `Editor.Provider` keep the same stack.
 */
export type Asks = ReadonlyMap<Compartment, readonly Extension[]>;

export const noAsks: Asks = new Map();

/** `asks` with `extension` asked of `compartment`, latest. */
export const withAsk = (asks: Asks, compartment: Compartment, extension: Extension): Asks =>
  new Map(asks).set(compartment, [...(asks.get(compartment) ?? []), extension]);

/** `asks` without the latest ask of `extension` of `compartment`; the same map when there is none. */
export function withoutAsk(asks: Asks, compartment: Compartment, extension: Extension): Asks {
  const list = asks.get(compartment) ?? [];
  const at = list.lastIndexOf(extension);
  if (at < 0) return asks;
  const next = new Map(asks);
  if (list.length > 1) next.set(compartment, [...list.slice(0, at), ...list.slice(at + 1)]);
  else next.delete(compartment);
  return next;
}

/** What `compartment` is asked to hold now, if anything. */
export const latestAsk = (asks: Asks, compartment: Compartment): Extension | undefined => asks.get(compartment)?.at(-1);

type Store = ReturnType<typeof createEditorStore>;

/** What the app hears of each change: `Editor.Root`'s `onDocChange` and `onStateChange`. */
export interface ChangeListeners {
  onDocChange?: ((doc: Node, state: EditorState) => void) | undefined;
  onStateChange?: ((state: EditorState, transactions: readonly Transaction[]) => void) | undefined;
}

/**
 * The view's `dispatchTransaction` for a state kept in `store`: each transaction applied to the
 * newest state, through the extensions' and the mode's filters, and the app told. A transaction is
 * made from the state the view last drew, which can be older than the newest (a plugin view
 * dispatching as the view updates, before React draws the one before it), so one made from an
 * older document is rebased over what was applied since, as prosemirror-collab rebases a peer's.
 */
export function useRebasingDispatch(store: Store, state: EditorState, listeners: ChangeListeners) {
  // What was applied since the state the view last drew, oldest first.
  const applied = useRef<readonly Transaction[]>([]);
  const update = useCallback(
    (next: EditorState, transactions: readonly Transaction[] = []) => {
      // A state made afresh (content in place of the empty document) has nothing to rebase over.
      applied.current = transactions.length || next.doc === store.get().doc ? [...applied.current, ...transactions] : [];
      store.set(next);
    },
    [store],
  );
  // Drawn: nothing is made from a state before this one any more.
  useIsomorphicLayoutEffect(() => {
    const from = applied.current.findIndex((tr) => tr.before === state.doc);
    applied.current = from < 0 ? [] : applied.current.slice(from);
  }, [state]);
  const latest = useLatest(listeners);
  const commit = useCallback(
    (view: EditorView | null, prev: EditorState, tr: Transaction) => {
      const result = prev.applyTransaction(tr);
      // Refused (by the mode, or another filter): nothing happened.
      if (result.state === prev) return;
      if (view) recordTransactions(view, prev, result);
      // A compartment reconfigured past facet values gets its plugins now.
      const state = settle(result.state);
      update(state, result.transactions);
      latest.current.onStateChange?.(state, result.transactions);
      if (state.doc !== prev.doc) latest.current.onDocChange?.(state.doc, state);
    },
    [update],
  );
  const dispatchTransaction = useCallback(
    function dispatchTransaction(this: EditorView, dispatched: Transaction) {
      const prev = store.get();
      const current = dispatched.before === prev.doc ? dispatched : rebaseTransaction(dispatched, applied.current, prev);
      if (!current) {
        if (process.env.NODE_ENV !== "production")
          logWarning(
            "react/transaction-dropped",
            "Editor.Root dropped a transaction made from a state it has moved past, which can't be rebased: it carries a plugin's own state for that older document (an undo does), or it was made from a state older than the one the view shows.",
          );
        return;
      }
      // As the editor records it (an edit as suggestions), applied in its place; the state's own
      // filters then refuse what the mode doesn't allow.
      const tr = correctTransaction(prev, current);
      // A transaction made from the view's state, which can be older than the newest, carries that
      // state's selection and stored marks. One that leaves the selection alone keeps the newest
      // instead, so a caret the arrows just moved doesn't go back, and the newest stored marks, as it
      // would have, unless it set its own or changed the text: ⌘B on a caret stays on.
      if (!tr.selectionSet) {
        const selection = prev.selection.map(tr.doc, changedMapping(tr));
        const marks = tr.storedMarksSet ? tr.storedMarks : tr.docChanged ? null : prev.storedMarks;
        if (!selection.eq(tr.selection)) tr.setSelection(selection).setStoredMarks(marks);
        else if (marks !== tr.storedMarks) tr.setStoredMarks(marks);
      }
      commit(this, prev, tr);
    },
    [store, commit],
  );
  return { update, commit, dispatchTransaction };
}

/**
 * HTML content, which waits for a DOM to parse it in: a server renders the editor empty, and
 * hydrating must render what the server did. Once the editor is on the page it replaces the empty
 * document as the app's own write (`mode.markBookkeeping`), from the state the editor has, so its
 * plugins keep their state: the content is where the editor starts, not an edit to undo or suggest.
 */
export function useDeferredContent(store: Store, waiting: Content | undefined, onPage: boolean, update: (state: EditorState) => void) {
  const pending = useRef(waiting);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the editor is first on the page.
  useIsomorphicLayoutEffect(() => {
    const content = pending.current;
    if (content === undefined || !onPage) return;
    pending.current = undefined;
    const state = store.get();
    setContent(content)(state, (tr) => update(state.apply(mode.markBookkeeping(tr.setSelection(Selection.atStart(tr.doc))))));
  }, [onPage]);
}

/**
 * Extensions added while the editor runs (a menu's keys, from `useExtension`) and compartments
 * asked to hold something else (`useCompartment`). Their plugins are resolved against the state's
 * schema with the base, so every plugin keeps its state, and are in the state before paint, so a
 * menu's keys are there before a key can come. `own` are the Root's plugins, kept last.
 */
export function useAddedExtensions(store: Store, base: Extension, own: readonly Plugin[], update: (state: EditorState) => void) {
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
  const [asks, setAsks] = useState<Asks>(noAsks);
  const reconfigure = useCallback((compartment: Compartment, more: Extension) => {
    setAsks((map) => withAsk(map, compartment, more));
    return () => setAsks((map) => withoutAsk(map, compartment, more));
  }, []);
  const contents = useMemo(() => {
    const top = new Map<Compartment, Extension>();
    for (const compartment of asks.keys()) {
      const latest = latestAsk(asks, compartment);
      if (latest) top.set(compartment, latest);
    }
    return top;
  }, [asks]);
  const schema = store.get().schema;
  // Reusing the editor's plugins and components until an extension comes or goes.
  const resolved = useMemo(
    () => resolveExtension(union(base, ...added), { schema, compartments: contents, state: store.get() }),
    [base, added, contents, schema, store],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: the store is the Root's for its life, read as it stands now.
  useIsomorphicLayoutEffect(() => {
    // Nothing added or swapped yet: the state already has the base's plugins.
    if (added === NONE && asks === noAsks) return;
    update(store.get().reconfigure({ plugins: [...resolved.plugins, ...own] }));
  }, [added, asks, resolved, own, update]);
  return { resolved, addExtension, reconfigure };
}

const NONE: readonly Extension[] = [];

/**
 * A new `mode` prop, set as a part would set it, with `mode.set`: one way to write the mode, so the
 * prop and a part that switched it never hold it apart. Applied as every transaction is, so
 * `onStateChange` hears it.
 */
export function useModeProp(
  editorMode: EditorMode,
  store: Store,
  view: EditorView | null,
  commit: (view: EditorView | null, prev: EditorState, tr: Transaction) => void,
) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new mode sets it.
  useIsomorphicLayoutEffect(() => {
    const prev = store.get();
    mode.set(editorMode)(prev, (tr) => commit(view, prev, tr));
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
