import { type Content, type Extension, createState, resolve, union } from "@editor-components/core";
import { ProseMirror, reactKeys, useEditorEffect } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorContext } from "../context";

export interface EditorRootProps {
  /** What the editor is made of: its nodes, marks, keys and plugins. Read once, so make it outside the component. */
  extension: Extension;
  /** What it starts with: a ProseMirror node, its JSON, or HTML. Read once. */
  defaultContent?: Content;
  /** Called after every change to the document (not on selection moves). */
  onDocChange?: (doc: Node, state: EditorState) => void;
  /** Called after every transaction, with the new state. */
  onStateChange?: (state: EditorState, tr: Transaction) => void;
  /** Whether it can be edited. */
  editable?: boolean;
  children?: ReactNode;
}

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
export function EditorRoot({ extension, defaultContent, onDocChange, onStateChange, editable = true, children }: EditorRootProps) {
  // react-prosemirror keys its React node views with this plugin; one instance, so its state is kept.
  const [keys] = useState(() => reactKeys());
  const [state, setState] = useState(() => {
    const made = createState(extension, { content: defaultContent });
    return made.reconfigure({ plugins: [...made.plugins, keys] });
  });
  const [view, setView] = useState<EditorView | null>(null);
  // Transactions can come several before a render (a paste, a plugin's follow-up), so each applies
  // to the newest state, kept here, and the callbacks run once per transaction, outside React's updater.
  const latest = useRef(state);
  latest.current = state;
  const callbacks = useRef({ onDocChange, onStateChange });
  callbacks.current = { onDocChange, onStateChange };
  const dispatchTransaction = (tr: Transaction) => {
    const next = latest.current.apply(tr);
    latest.current = next;
    setState(next);
    callbacks.current.onStateChange?.(next, tr);
    if (tr.docChanged) callbacks.current.onDocChange?.(next.doc, next);
  };

  // Extensions added while the editor runs (a menu's keys, from useExtension). Their plugins are
  // resolved against the state's schema with the base, so every plugin keeps its state.
  const [added, setAdded] = useState<readonly Extension[]>([]);
  const addExtension = useCallback((more: Extension) => {
    setAdded((list) => [...list, more]);
    return () => setAdded((list) => list.filter((e) => e !== more));
  }, []);
  const first = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the base extension is read once, like the content.
  useEffect(() => {
    if (first.current && added.length === 0) return;
    first.current = false;
    const plugins = [...resolve(union(extension, ...added), latest.current.schema).plugins, keys];
    const next = latest.current.reconfigure({ plugins });
    latest.current = next;
    setState(next);
  }, [added, keys]);

  const context = useMemo(() => ({ state, view, addExtension }), [state, view, addExtension]);
  return (
    <EditorContext.Provider value={context}>
      <ProseMirror state={state} dispatchTransaction={dispatchTransaction} editable={() => editable}>
        <ViewBridge onView={setView} />
        {children}
      </ProseMirror>
    </EditorContext.Provider>
  );
}
