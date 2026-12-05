import type { Content, Editor } from "@editor-components/core";
import { ProseMirror, reactKeys } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { EditorContext } from "../context";

export interface EditorRootProps {
  editor: Editor;
  /** What it starts with, when not the editor's own default. Read once. */
  defaultContent?: Content;
  /** Called after every change to the document (not on selection moves). */
  onDocChange?: (doc: Node, state: EditorState) => void;
  /** Called after every transaction, with the new state. */
  onStateChange?: (state: EditorState, tr: Transaction) => void;
  /** Whether it can be edited. */
  editable?: boolean;
  children?: ReactNode;
}

/**
 * The editor's state and its ProseMirror view, for the parts inside: `<Editor.Content>` for the
 * text, and any toolbar or menu, which read the state with `useEditorState`.
 */
export function EditorRoot({ editor, defaultContent, onDocChange, onStateChange, editable = true, children }: EditorRootProps) {
  // react-prosemirror keys its React node views with this plugin; one instance, so its state is kept.
  const [keys] = useState(() => reactKeys());
  const [state, setState] = useState(() => {
    const made = editor.createState(defaultContent === undefined ? {} : { content: defaultContent });
    return made.reconfigure({ plugins: [...made.plugins, keys] });
  });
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
  // An extension added while the editor runs (a menu's keys, from useExtension) changes the plugins.
  // Children's effects run before this one, so a menu mounted with the editor has already added its
  // extension: catch up once, then follow every change.
  useEffect(() => {
    const sync = () => {
      const plugins = [...editor.plugins, keys];
      const held = latest.current.plugins;
      if (held.length === plugins.length && held.every((p, i) => p === plugins[i])) return;
      const next = latest.current.reconfigure({ plugins });
      latest.current = next;
      setState(next);
    };
    sync();
    return editor.subscribe(sync);
  }, [editor, keys]);
  const context = useMemo(() => ({ editor, state }), [editor, state]);
  return (
    <EditorContext.Provider value={context}>
      <ProseMirror state={state} dispatchTransaction={dispatchTransaction} editable={() => editable}>
        {children}
      </ProseMirror>
    </EditorContext.Provider>
  );
}
