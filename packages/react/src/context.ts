import type { Compartment, Extension } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createContext, useContext } from "react";

/** The editor state being drawn, and a way to hear when a new one is committed, for `useSyncExternalStore`. */
export interface EditorStore {
  get(): EditorState;
  subscribe(listener: () => void): () => void;
}

/** A store holding `state`; `set` replaces it, and `notify` tells subscribers. */
export function createEditorStore(state: EditorState): EditorStore & { set(state: EditorState): void; notify(): void } {
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next) => {
      state = next;
    },
    notify: () => {
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * What the parts inside a Root or Provider share. It changes only when the view mounts or `editable` changes, so a part re-renders
 * for a new state only through `useEditorState`, and only when what it reads changed.
 */
export interface EditorContextValue {
  store: EditorStore;
  /** ProseMirror's view, once it is mounted. */
  view: EditorView | null;
  /** Whether the text can be edited, as the Root's `editable` says. */
  editable: boolean;
  /** Add an extension's plugins while the editor runs; returns how to take them away. */
  addExtension: (extension: Extension) => () => void;
  /** Have a compartment hold `extension`; returns how to give it back what the tree gives it. */
  reconfigure: (compartment: Compartment, extension: Extension) => () => void;
}

/** The nearest `Editor.Root`'s or `Editor.Provider`'s store and view. */
export const EditorContext = createContext<EditorContextValue | null>(null);

/** The store and view from the nearest `Editor.Root` or `Editor.Provider`; `hook` names the caller in the error when there is none. */
export function useEditorContext(hook: string): EditorContextValue {
  const value = useContext(EditorContext);
  if (!value) throw new Error(`${hook} must be called inside <Editor.Root> or <Editor.Provider>.`);
  return value;
}
