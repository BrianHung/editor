import type { Compartment, Extension } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { createContext, useContext } from "react";

/**
 * The editor's state, and a way to hear when there is a new one, for `useSyncExternalStore`. It is
 * set where a transaction is applied or in a commit, never while rendering, so every component of
 * one render reads the same state.
 */
export interface EditorStore {
  get(): EditorState;
  subscribe(listener: () => void): () => void;
}

/** A store holding `state`; `set` replaces it and tells subscribers. */
export function createEditorStore(state: EditorState): EditorStore & { set(state: EditorState): void } {
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next) => {
      if (next === state) return;
      state = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * What the parts inside a Root or Provider share. It changes only when the view mounts, so a part re-renders
 * for a new state only through `useEditorState`, and only when what it reads changed.
 */
export interface EditorContextValue {
  store: EditorStore;
  /** ProseMirror's view, once it is mounted. */
  view: EditorView | null;
  /** Add an extension's plugins while the editor runs; returns how to take them away. */
  addExtension: (extension: Extension) => () => void;
  /** Have a compartment hold `extension`; returns how to give it back what the tree gives it. */
  reconfigure: (compartment: Compartment, extension: Extension) => () => void;
  /** Drawn by `Editor.Static`: nothing can edit it, whatever its state's mode. */
  drawnOnly?: boolean | undefined;
}

/** The nearest `Editor.Root`'s or `Editor.Provider`'s store and view. */
export const EditorContext = createContext<EditorContextValue | null>(null);

/** The store and view from the nearest `Editor.Root` or `Editor.Provider`; `hook` names the caller in the error when there is none. */
export function useEditorContext(hook: string): EditorContextValue {
  const value = useContext(EditorContext);
  if (!value) throw editorError("react/outside-editor", `${hook} must be called inside <Editor.Root> or <Editor.Provider>.`);
  return value;
}
