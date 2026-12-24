import type { Compartment, Extension } from "@editor-components/core";
import { createContext } from "react";

/**
 * What `Editor.Root` does for its parts that react-prosemirror's `<ProseMirror>` has no word for:
 * change the plugins of the state it keeps. The view and the state are react-prosemirror's. It never
 * changes, so no part re-renders for it.
 */
export interface EditorContextValue {
  /** Add an extension's plugins while the editor runs; returns how to take them away. */
  addExtension: (extension: Extension) => () => void;
  /** Have a compartment hold `extension`; returns how to give it back what the tree gives it. */
  reconfigure: (compartment: Compartment, extension: Extension) => () => void;
}

/** The nearest `Editor.Root`'s; null under a `<ProseMirror>` the app renders itself, or `Editor.Static`. */
export const EditorContext = createContext<EditorContextValue | null>(null);
