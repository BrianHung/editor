import {
  type Compartment,
  type Content,
  type EditorMode,
  type Extension,
  createState,
  defineCompartment,
  defineMode,
  filterDispatch,
  parseContent,
  resolve,
  union,
} from "@editor-components/core";
import { ProseMirror, reactKeys, useEditorEffect } from "@handlewithcare/react-prosemirror";
import type { Node, Schema } from "prosemirror-model";
import { EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EditorContext, createEditorStore } from "../context";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { rebase } from "./rebase";

/** Props for `Editor.Root`. */
export interface RootProps {
  /**
   * What the editor is made of: its nodes, marks, keys and plugins. Read once, when the Root
   * mounts, like `defaultContent`; to change the plugins of a running editor, use `useExtension`.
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
  /** Called after every transaction, with the new state. */
  onStateChange?: (state: EditorState, tr: Transaction) => void;
  /**
   * What the person may do: `"edit"` (the default), `"suggest"`, `"comment"` or `"view"`. In
   * `"comment"` and `"view"` nothing they do changes the document, and another peer's edits still
   * arrive. It can change while the editor runs.
   */
  mode?: EditorMode;
  children?: ReactNode;
}

const NONE: readonly Extension[] = [];
/** How many of the last transactions a stale one can be rebased over. */
const REBASE_LIMIT = 100;
const NO_CONTENTS: ReadonlyMap<Compartment, Extension> = new Map();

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
  // The mode sits in a compartment of the Root's own, in front of the base extension, so it wins
  // over a mode the extension sets; a new `mode` swaps what it holds.
  const [modes] = useState(() => defineCompartment("root-mode"));
  // The base extension, as it was on mount; a new value of the prop later is not read.
  const [extension] = useState(() => union(modes.of(defineMode(mode)), initial));
  // react-prosemirror keys its React node views with this plugin; one instance, so its state is kept.
  const [keys] = useState(() => reactKeys());
  // HTML can't be parsed on a server, and hydrating must render what the server did: until the
  // editor is on the page in a browser, HTML content waits, and the document is empty.
  const onPage = useSyncExternalStore(subscribeNever, onClient, onServer);
  const [waiting] = useState(() => typeof defaultContent === "string" && !onPage);
  const [state, setState] = useState(() => {
    const made = createState(extension, { schema, content: waiting ? undefined : defaultContent });
    return made.reconfigure({ plugins: [...made.plugins, keys] });
  });
  // The parts and node views read the state from this store. It holds the state this render draws,
  // set while rendering as react-prosemirror's own selectors are, so a node view drawn for a new
  // document reads that document and not the one before (a pasted block can be past the old end).
  // Subscribers hear of it once it is committed.
  const [store] = useState(() => createEditorStore(state));
  store.set(state);
  useIsomorphicLayoutEffect(() => store.notify(), [store, state]);
  const [view, setView] = useState<EditorView | null>(null);
  // The newest state, which every transaction applies to: transactions can come several before a
  // render (a paste, a plugin's follow-up). It is written only where a new state is made, never
  // while rendering: a render can run with an older state than the newest (React may render an
  // urgent update before a transition's), and must not take the editor back to it.
  const latest = useRef(state);
  // The last transactions applied, oldest first: what one made from an older state (a key pressed
  // again before React drew the last one, a plugin view dispatching from the view's state) is
  // rebased over.
  const applied = useRef<readonly Transaction[]>([]);
  const update = useCallback((next: EditorState, transactions: readonly Transaction[] = []) => {
    // A state made afresh (content in place of the empty document) has nothing to rebase over.
    applied.current = transactions.length || next.doc === latest.current.doc ? [...applied.current, ...transactions].slice(-REBASE_LIMIT) : [];
    latest.current = next;
    setState(next);
  }, []);
  // HTML waiting for a DOM to parse it in.
  const pending = useRef(waiting ? defaultContent : undefined);
  useIsomorphicLayoutEffect(() => {
    const content = pending.current;
    if (content === undefined || !onPage) return;
    pending.current = undefined;
    // A new state rather than a transaction: the content is where the editor starts, not an edit to undo.
    const { schema, plugins } = latest.current;
    update(EditorState.create({ schema, plugins, doc: parseContent(schema, content) }));
  }, [onPage]);
  // The callbacks of the last committed render, so a render that is thrown away never runs its own.
  const callbacks = useRef({ onDocChange, onStateChange });
  useIsomorphicLayoutEffect(() => {
    callbacks.current = { onDocChange, onStateChange };
  });
  const dispatchTransaction = useCallback(
    (dispatched: Transaction) => {
      const prev = latest.current;
      // Made from a document the editor has moved past (a key pressed again before React drew the
      // last one, a plugin view dispatching from the view's older state): its steps are mapped over
      // what was applied since, as prosemirror-collab rebases a peer's. One made from a document
      // older than the last `REBASE_LIMIT` transactions is dropped.
      const current = dispatched.before === prev.doc || dispatched.before.eq(prev.doc) ? dispatched : rebase(dispatched, applied.current, prev);
      if (!current) return;
      // What the extensions dispatch instead (an edit recorded as a suggestion), or nothing when one
      // drops it; then the state's own filter, which refuses what the mode doesn't allow.
      const tr = filterDispatch(prev, current);
      if (!tr) return;
      // A transaction made from the view's state, which can be older than the newest (a plugin view
      // dispatching before a render reached it), carries that state's selection. One that leaves the
      // selection alone keeps the newest instead, so a caret the arrows just moved doesn't go back.
      if (!tr.selectionSet) {
        const selection = prev.selection.map(tr.doc, tr.mapping);
        if (!selection.eq(tr.selection)) {
          // And the newest stored marks, as it would have, unless it set its own or changed the text.
          const marks = tr.storedMarksSet ? tr.storedMarks : tr.docChanged ? null : prev.storedMarks;
          tr.setSelection(selection).setStoredMarks(marks);
        }
      }
      const { state: next, transactions } = prev.applyTransaction(tr);
      // Refused (by the mode, or another filter): nothing happened.
      if (next === prev) return;
      update(next, transactions);
      callbacks.current.onStateChange?.(next, tr);
      if (next.doc !== prev.doc) callbacks.current.onDocChange?.(next.doc, next);
    },
    [update],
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
  // What compartments hold now, where it isn't what the tree gives them (from useCompartment).
  const [contents, setContents] = useState<ReadonlyMap<Compartment, Extension>>(NO_CONTENTS);
  const reconfigure = useCallback((compartment: Compartment, more: Extension) => {
    setContents((map) => new Map(map).set(compartment, more));
    return () =>
      setContents((map) => {
        if (map.get(compartment) !== more) return map;
        const next = new Map(map);
        next.delete(compartment);
        return next;
      });
  }, []);
  // What the base and the added extensions resolve to. Resolving is cached per schema, so the
  // plugins and components are the same objects until an extension comes or goes.
  const resolved = useMemo(() => resolve(union(extension, ...added), state.schema, { compartments: contents }), [extension, added, contents, state.schema]);
  // Before paint, as useExtension adds them, so a menu's keys are in the state before a key can come.
  useIsomorphicLayoutEffect(() => {
    // Nothing added or swapped yet: the state already has the base's plugins.
    if (added === NONE && contents === NO_CONTENTS) return;
    update(latest.current.reconfigure({ plugins: [...resolved.plugins, keys] }));
  }, [added, contents, resolved, keys, update]);

  // The tree holds the mode the Root mounted with; another is swapped in, and given back when the
  // prop returns to it.
  const [mounted] = useState(mode);
  useIsomorphicLayoutEffect(() => (mode === mounted ? undefined : reconfigure(modes, defineMode(mode))), [mode, mounted, modes, reconfigure]);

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
