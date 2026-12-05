import type { Extension } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createContext, useContext } from "react";

export interface EditorContextValue {
  state: EditorState;
  /** ProseMirror's view, once it is mounted. */
  view: EditorView | null;
  /** Add an extension's plugins while the editor runs; returns how to take them away. */
  addExtension: (extension: Extension) => () => void;
}

export const EditorContext = createContext<EditorContextValue | null>(null);

/** The state and view from the nearest `Editor.Root`. */
export function useEditorContext(part: string): EditorContextValue {
  const value = useContext(EditorContext);
  if (!value) throw new Error(`<${part}> must be inside <Editor.Root>.`);
  return value;
}
