import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useMemo, useState } from "react";
import { createEditorStore, EditorContext } from "../context";
import { useIsomorphicLayoutEffect } from "../layout-effect";

/** Props for `Editor.Provider`. */
export interface ProviderProps {
  /** The view you mounted, or null before it is. */
  view: EditorView | null;
  /** The view's state, as you render it: a new one on every transaction. */
  state: EditorState;
  /** The parts and hooks that read the view. */
  children?: ReactNode;
}

const ownerAddsPlugins = () => {
  throw new Error(
    "Under <Editor.Provider>, the view's owner makes its plugins: put the extension in its state rather than adding it with useExtension or useCompartment.",
  );
};

/**
 * The hooks and parts for a view you own rather than one `Editor.Root` mounts; render it with the
 * view's state on every change.
 */
export function Provider({ view, state, children }: ProviderProps) {
  // The state is yours, so it is set once a render with it commits, before paint: until then the
  // parts read the one before, as the view showed it.
  const [store] = useState(() => createEditorStore(state));
  useIsomorphicLayoutEffect(() => store.set(state), [store, state]);
  const context = useMemo(() => ({ store, view, addExtension: ownerAddsPlugins, reconfigure: ownerAddsPlugins }), [store, view]);
  return <EditorContext.Provider value={context}>{children}</EditorContext.Provider>;
}
