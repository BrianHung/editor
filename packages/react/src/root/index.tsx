import { nodeViewsOf } from "../components";
import { type Content, createState, type EditorMode, type Extension, mode, union } from "@editor-components/core";
import { ProseMirror, reactKeys, useEditorEffect } from "@handlewithcare/react-prosemirror";
import type { Node, Schema } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useMemo, useState, useSyncExternalStore } from "react";
import { EditorContext, createEditorStore } from "../context";
import { untrackedInput } from "../untracked-input";
import { useAddedExtensions, useDeferredContent, useModeProp, useReadOnce, useRebasingDispatch } from "./hooks";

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
  schema?: Schema | undefined;
  /**
   * What it starts with: a ProseMirror node, its JSON, or HTML. Read once. HTML needs a DOM to parse,
   * so a server renders the editor empty and the browser fills it in once it hydrates; pass JSON
   * to render the content on the server too.
   */
  defaultContent?: Content | undefined;
  /** Called after every change to the document (not on selection moves). */
  onDocChange?: ((doc: Node, state: EditorState) => void) | undefined;
  /**
   * Called after every dispatch the editor applies, with the new state and the transactions that
   * made it: the dispatched one first, then those plugins appended to it (a block's id, a trailing
   * paragraph), as `EditorState.applyTransaction` returns them. A dispatch a filter refused calls
   * nothing.
   */
  onStateChange?: ((state: EditorState, transactions: readonly Transaction[]) => void) | undefined;
  /**
   * What the person may do: `"edit"` (the default), `"suggest"`, `"comment"` or `"view"`. In
   * `"comment"` and `"view"` nothing they do changes the document, and another peer's edits still
   * arrive. It can change while the editor runs.
   */
  mode?: EditorMode | undefined;
  /** The parts: `Editor.Content` for the text, and the toolbars and menus that read the editor. */
  children?: ReactNode | undefined;
}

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
export function Root({ extension: initial, schema, defaultContent, onDocChange, onStateChange, mode: editorMode = "edit", children }: RootProps) {
  // The base extension, as it was on mount; a new value of the prop later is not read. The mode
  // comes first, so it wins over a mode the extension sets.
  const [extension] = useState(() => union(mode({ mode: editorMode }), initial));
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
  const { update, commit, dispatchTransaction } = useRebasingDispatch(store, state, { onDocChange, onStateChange });
  useDeferredContent(store, waiting ? defaultContent : undefined, onPage, update);
  const { resolved, addExtension, reconfigure } = useAddedExtensions(store, extension, own, update);
  useModeProp(editorMode, store, view, commit);
  useReadOnce(
    { initial, schema },
    "react/extension-changed",
    "Editor.Root reads `extension` and `schema` once, when it mounts, and ignored a new one. Make the extension outside the component or with useMemo; add to it while the editor runs with useExtension or useCompartment, or give the Root a new `key` to start again with another.",
  );

  const context = useMemo(() => ({ store, view, addExtension, reconfigure }), [store, view, addExtension, reconfigure]);
  return (
    <EditorContext.Provider value={context}>
      <ProseMirror
        state={state}
        dispatchTransaction={dispatchTransaction}
        nodeViewComponents={nodeViewsOf(resolved.components.nodes)}
        markViewComponents={resolved.components.marks}
      >
        <ViewBridge onView={setView} />
        {children}
      </ProseMirror>
    </EditorContext.Provider>
  );
}
