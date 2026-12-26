import { drawsComponents, viewComponentsOf } from "../views";
import { Compartment, type Content, createState, type EditorMode, type Extension, mode } from "@editor-components/core";
import { ProseMirror, reactKeys, useEditorEffect } from "@handlewithcare/react-prosemirror";
import type { Node, Schema } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EditorContext } from "../context";
import { Dispatcher } from "../dispatcher";
import { untrackedInput } from "../untracked-input";
import { type EditorChangeDetails, useAddedExtensions, useDeferredContent, useModeProp, useReadOnce, useRootDispatch } from "./hooks";

export type { EditorChangeDetails } from "./hooks";

/** Props for `Editor.Root`. */
export interface RootProps {
  /**
   * What the editor is made of, its nodes, marks, keys and plugins: an extension or an array of
   * them, written in place (`extensions={[basicSetup(), table()]}`). Read once, when the Root
   * mounts, like `defaultContent`: a new array in a later render is not read. To change a running
   * editor's plugins, use `useExtension` (with `{ compartment }` to swap one), or give the Root a new
   * `key` to start again.
   */
  extensions: Extension;
  /**
   * A schema to use rather than one made from the extensions' nodes and marks, which must all be in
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
  /**
   * Called for every change to the document (not on selection moves), before the editor keeps it,
   * with `onStateChange`'s details: `details.cancel()` refuses it.
   */
  onDocChange?: ((doc: Node, details: EditorChangeDetails) => void) | undefined;
  /**
   * Called for every dispatch the editor applies, before it keeps the new state, with why it
   * changed (`details.reason`), the transactions that made it (`details.transactions`: the
   * dispatched one first, then those plugins appended to it, a block's id or a trailing paragraph)
   * and `details.cancel()`, which refuses them, as a filter would. A dispatch a filter refused calls nothing.
   */
  onStateChange?: ((state: EditorState, details: EditorChangeDetails) => void) | undefined;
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

/** Hands the mounted view up to the Root, which is outside the `<ProseMirror>` it renders. */
function ViewBridge({ view }: { view: { current: EditorView | null } }) {
  useEditorEffect((mounted) => {
    view.current = mounted;
    return () => {
      view.current = null;
    };
  }, []);
  return null;
}

/**
 * The editor: a ProseMirror state made from `extensions`, and its view, for the parts inside:
 * `<Editor.Content>` for the text, and any toolbar or menu, which read the state with
 * `useEditorState` and run commands on the view.
 */
export function Root({ extensions: initial, schema, defaultContent, onDocChange, onStateChange, mode: editorMode = "edit", children }: RootProps) {
  // What `useExtension` adds while the editor runs, in a compartment of the Root's own.
  const [extras] = useState(() => Compartment.define("added extensions"));
  // The extensions as they were on mount; a new value of the prop later is not read. The mode
  // comes first, so it wins over a mode the extensions set.
  const [extension] = useState(() => [mode({ mode: editorMode }), initial, extras.of([]), drawsComponents]);
  // HTML can't be parsed on a server, and hydrating must render what the server did: until the
  // editor is on the page in a browser, HTML content waits, and the document is empty.
  const onPage = useSyncExternalStore(subscribeNever, onClient, onServer);
  const [waiting] = useState(() => typeof defaultContent === "string" && !onPage);
  // The parts read the state react-prosemirror renders, which keeps one render reading one state
  // throughout (a node view drawn for a pasted block reads the document it is in). The newest state
  // applied, the dispatcher's, can be ahead of it, for a dispatch made before React draws the one before.
  const [state, setState] = useState(() => {
    const made = createState(extension, { schema, content: waiting ? undefined : defaultContent });
    // One instance of each, so their state is kept: react-prosemirror keys its React node views with
    // the first; the second reads an edit the browser made itself, with no `beforeinput`.
    return made.reconfigure({ plugins: [...made.plugins, reactKeys(), untrackedInput()] });
  });
  const [dispatcher] = useState(() => new Dispatcher(setState, state));
  const view = useRef<EditorView | null>(null);
  const { dispatchTransaction, dispatch } = useRootDispatch(dispatcher, view, { onDocChange, onStateChange });
  useDeferredContent(dispatcher, waiting ? defaultContent : undefined, onPage);
  const { addExtension, swaps } = useAddedExtensions(extras, dispatcher, dispatch);
  useModeProp(editorMode, dispatcher, dispatch);
  // Not `extensions`: an array written in place is a new one every render, and is read once as
  // `defaultContent` is. A schema is made once by the app, so a new one is a mistake worth saying.
  useReadOnce(
    { schema },
    "react/schema-changed",
    "Editor.Root reads `schema` once, when it mounts, and ignored a new one. Give the Root a new `key` to start again with another.",
  );

  const context = useMemo(() => ({ addExtension, swaps }), [addExtension, swaps]);
  const views = viewComponentsOf(state);
  return (
    <EditorContext.Provider value={context}>
      <ProseMirror
        state={state}
        dispatchTransaction={dispatchTransaction}
        nodeViewComponents={views.nodeViewComponents}
        markViewComponents={views.markViewComponents}
      >
        <ViewBridge view={view} />
        {children}
      </ProseMirror>
    </EditorContext.Provider>
  );
}
