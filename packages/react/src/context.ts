import type { Editor } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { createContext, useContext } from "react";

export interface EditorContextValue {
  editor: Editor;
  state: EditorState;
}

export const EditorContext = createContext<EditorContextValue | null>(null);

/** The editor and its current state, from the nearest `Editor.Root`. */
export function useEditorContext(part: string): EditorContextValue {
  const value = useContext(EditorContext);
  if (!value) throw new Error(`<${part}> must be inside <Editor.Root>.`);
  return value;
}
