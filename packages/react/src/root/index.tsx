import {
  type Compartment,
  type Content,
  type EditorMode,
  type Extension,
  changedMapping,
  createState,
  defineMode,
  filterDispatch,
  parseContent,
  resolveExtension,
  setMode,
  union,
} from "@editor-components/core";
import { recordTransactions, rebaseTransaction } from "@editor-components/core/binding";
import { ProseMirror, reactKeys, useEditorEffect } from "@handlewithcare/react-prosemirror";
import type { Node, Schema } from "prosemirror-model";
import { EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EditorContext, createEditorStore } from "../context";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { untrackedInput } from "../untracked-input";

/** Props for `Editor.Root`. */
export interface RootProps {
  /**
   * What the editor is made of: its nodes, marks, keys and plugins. Read once, when the Root
   * mounts, like `defaultContent` (a new one later is ignored, with a warning in development); to
   * change the plugins of a running editor, use `useExtension` or `useCompartment`.
   */
  extension: Extension;
  /**
   * A schema to use rather than one made from the extension's nodes and marks, which must all be in
   * it (`createState`'s `schema`): one a CRDT binding's document is in, so that document, as
   * `defaultContent`, is used as it is. Read once.
   */
  schema?: Schema;
  /**
   * What it starts with: a ProseMirror node, its JSON, or HTML. Read once. HTML needs a DOM to parse,
   * so a server renders the editor empty and the browser fills it in once it hydrates; pass JSON
   * to render the content on the server too.
   */
  defaultContent?: Content;
  /** Called after every change to the document (not on selection moves). */
  onDocChange?: (doc: Node, state: EditorState) => void;
  /**
   * Called after every dispatch the editor applies, with the new state and the transactions that
   * made it: the dispatched one first, then those plugins appended to it (a block's id, a trailing
   * paragraph), as `EditorState.applyTransaction` returns them. A dispatch a filter refused calls
   * nothing.
   */
  onStateChange?: (state: EditorState, transactions: readonly Transaction[]) => void;
  /**
   * What the person may do: `"edit"` (the default), `"suggest"`, `"comment"` or `"view"`. In
   * `"comment"` and `"view"` nothing they do changes the document, and another peer's edits still
   * arrive. It can change while the editor runs.
   */
  mode?: EditorMode;
  /** The parts: `Editor.Content` for the text, and the toolbars and menus that read the editor. */
  children?: ReactNode;
}

const NONE: readonly Extension[] = [];
const NO_CONTENTS: ReadonlyMap<Compartment, Extension> = new Map();
const NO_ASKED: ReadonlyMap<Compartment, readonly Extension[]> = new Map();

const subscribeNever = () => () => {};
const onClient = () => true;
const onServer = () => false;

/** Hands the mounted view up to the Root. */
function ViewBridge({ onView }: { onView: (view: EditorView | null) => void }) {
  useEditorEffect((view) => {
    onView(view);
    return () => onView(null);
  }, []);
  return null;
}

/**
 * The editor: a ProseMirror state made from `extension`, and its view, for the parts inside:
 * `<Editor.Content>` for the text, and any toolbar or menu, which read the state with
 * `useEditorState` and run commands on the view.
 */
export function Root({ extension: initial, schema, defaultContent, onDocChange, onStateChange, mode = "edit", children }: RootProps) {
  // The base extension, as it was on mount; a new value of the prop later is not read. The mode
  // comes first, so it wins over a mode the extension sets.
  const [extension] = useState(() => union(defineMode({ mode }), initial));
  // One instance of each, so their state is kept: react-prosemirror keys its React node views with
  // the first; the second reads an edit the browser made itself, with no `beforeinput`.
  const [own] = useState(() => [reactKeys(), untrackedInput()]);
  // HTML can't be parsed on a server, and hydrating must render what the server did: until the
  // editor is on the page in a browser, HTML content waits, and the document is empty.
  const onPage = useSyncExternalStore(subscribeNever, onClient, onServer);
  const [waiting] = useState(() => typeof defaultContent === "string" && !onPage);
  // The editor's state lives in this store rather than in React's: a transaction sets it where it is
  // applied, never while rendering, and the Root, the parts and the node views all read it with
  // useSyncExternalStore, so one render reads one state throughout (a node view drawn for a pasted
  // block reads the document it is in).
  const [store] = useState(() => {
    const made = createState(extension, { schema, content: waiting ? undefined : defaultContent });
    return createEditorStore(made.reconfigure({ plugins: [...made.plugins, ...own] }));
  });
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  const [view, setView] = useState<EditorView | null>(null);
  // What was applied since the state the view last drew, oldest first. A transaction is made from
  // that state (a plugin view dispatching as the view updates, before React draws the one before it),
  // so one made from an older document is rebased over these.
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
  // HTML waiting for a DOM to parse it in.
  const pending = useRef(waiting ? defaultContent : undefined);
  useIsomorphicLayoutEffect(() => {
    const content = pending.current;
    if (content === undefined || !onPage) return;
    pending.current = undefined;
    // A new state rather than a transaction: the content is where the editor starts, not an edit to undo.
    const { schema, plugins } = store.get();
    update(EditorState.create({ schema, plugins, doc: parseContent(schema, content) }));
  }, [onPage]);
  // The callbacks of the last committed render, so a render that is thrown away never runs its own.
  const callbacks = useRef({ onDocChange, onStateChange });
  useIsomorphicLayoutEffect(() => {
    callbacks.current = { onDocChange, onStateChange };
  });
  // Apply a transaction to the newest state, and tell the view's listeners and the app.
  const commit = useCallback(
    (view: EditorView | null, prev: EditorState, tr: Transaction) => {
      const result = prev.applyTransaction(tr);
      // Refused (by the mode, or another filter): nothing happened.
      if (result.state === prev) return;
      if (view) recordTransactions(view, prev, result);
      update(result.state, result.transactions);
      callbacks.current.onStateChange?.(result.state, result.transactions);
      if (result.state.doc !== prev.doc) callbacks.current.onDocChange?.(result.state.doc, result.state);
    },
    [update],
  );
  const dispatchTransaction = useCallback(
    function dispatchTransaction(this: EditorView, dispatched: Transaction) {
      const prev = store.get();
      // Made from a document the editor has moved past (a plugin view dispatching from the state the
      // view still shows): its steps are mapped over what was applied since, as prosemirror-collab
      // rebases a peer's.
      const current = dispatched.before === prev.doc ? dispatched : rebaseTransaction(dispatched, applied.current, prev);
      if (!current) {
        if (process.env.NODE_ENV !== "production")
          console.warn(
            "Editor.Root dropped a transaction made from a state it has moved past, which can't be rebased: it carries a plugin's own state for that older document (an undo does), or it was made from a state older than the one the view shows.",
          );
        return;
      }
      // What the extensions dispatch instead (an edit recorded as a suggestion), or nothing when one
      // drops it; then the state's own filter, which refuses what the mode doesn't allow.
      const tr = filterDispatch(prev, current);
      if (!tr) return;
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

  // Extensions added while the editor runs (a menu's keys, from useExtension). Their plugins are
  // resolved against the state's schema with the base, so every plugin keeps its state.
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
  // What each compartment is asked to hold, latest last, where it isn't what the tree gives it (from
  // useCompartment): when the latest asker goes, the one before it holds it again.
  const [asked, setAsked] = useState<ReadonlyMap<Compartment, readonly Extension[]>>(NO_ASKED);
  const reconfigure = useCallback((compartment: Compartment, more: Extension) => {
    setAsked((map) => new Map(map).set(compartment, [...(map.get(compartment) ?? []), more]));
    return () =>
      setAsked((map) => {
        const list = map.get(compartment) ?? [];
        const at = list.lastIndexOf(more);
        if (at < 0) return map;
        const next = new Map(map);
        if (list.length > 1) next.set(compartment, [...list.slice(0, at), ...list.slice(at + 1)]);
        else next.delete(compartment);
        return next;
      });
  }, []);
  const contents = useMemo(() => {
    if (asked === NO_ASKED) return NO_CONTENTS;
    const top = new Map<Compartment, Extension>();
    for (const [compartment, list] of asked) {
      const latest = list[list.length - 1];
      if (latest) top.set(compartment, latest);
    }
    return top;
  }, [asked]);
  // What the base and the added extensions resolve to, reusing the editor's plugins and components
  // until an extension comes or goes.
  const resolved = useMemo(
    () => resolveExtension(union(extension, ...added), { schema: state.schema, compartments: contents, state: store.get() }),
    [extension, added, contents, state.schema, store],
  );
  // Before paint, as useExtension adds them, so a menu's keys are in the state before a key can come.
  useIsomorphicLayoutEffect(() => {
    // Nothing added or swapped yet: the state already has the base's plugins.
    if (added === NONE && contents === NO_CONTENTS) return;
    update(store.get().reconfigure({ plugins: [...resolved.plugins, ...own] }));
  }, [added, contents, resolved, own, update]);

  // `extension` and `schema` are read once: a new one later (made in the render, say) is ignored,
  // which a reader can't tell, so say it once, in development.
  const [first] = useState(() => ({ initial, schema }));
  const warned = useRef(false);
  useIsomorphicLayoutEffect(() => {
    if (process.env.NODE_ENV === "production" || warned.current || (initial === first.initial && schema === first.schema)) return;
    warned.current = true;
    console.warn(
      "Editor.Root reads `extension` and `schema` once, when it mounts, and ignored a new one. Make the extension outside the component or with useMemo; add to it while the editor runs with useExtension or useCompartment, or give the Root a new `key` to start again with another.",
    );
  }, [initial, schema, first]);

  // A new `mode` is set as a part would set it, with `setMode`: one way to write the mode, so the
  // prop and a part that switched it never hold it apart. Applied as every transaction is, so
  // `onStateChange` hears it.
  useIsomorphicLayoutEffect(() => {
    const prev = store.get();
    setMode(mode)(prev, (tr) => commit(view, prev, tr));
  }, [mode]);

  const context = useMemo(() => ({ store, view, addExtension, reconfigure }), [store, view, addExtension, reconfigure]);
  return (
    <EditorContext.Provider value={context}>
      <ProseMirror
        state={state}
        dispatchTransaction={dispatchTransaction}
        nodeViewComponents={resolved.components.nodes}
        markViewComponents={resolved.components.marks}
      >
        <ViewBridge onView={setView} />
        {children}
      </ProseMirror>
    </EditorContext.Provider>
  );
}
