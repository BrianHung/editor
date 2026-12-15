import type { Compartment, Extension } from "@editor-components/core";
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
  throw new Error("Under <Editor.Provider>, the view's owner makes its plugins: put the extension in its state rather than adding it with useExtension.");
};

/**
 * `useCompartment` under a view you own: the compartment's facet values swapped in a transaction
 * (`compartment.swap`) as each part asks, latest last, and given back to the one before when a part
 * lets go, or to what the tree held once none is left. Plugins and keys in a compartment are the
 * owner's to reconfigure. Run from the parts' effects, after React commits.
 */
function swapper(view: EditorView | null) {
  const asked = new Map<Compartment, { tree: Extension; list: Extension[] }>();
  return (compartment: Compartment, extension: Extension) => {
    if (!view || view.isDestroyed) return () => {};
    let held = asked.get(compartment);
    if (!held) {
      const tree = compartment.get(view.state);
      if (tree === undefined) return () => {};
      held = { tree, list: [] };
      asked.set(compartment, held);
    }
    const { list, tree } = held;
    const show = () => void (view.isDestroyed || compartment.swap(list[list.length - 1] ?? tree)(view.state, view.dispatch, view));
    list.push(extension);
    show();
    return () => {
      const at = list.lastIndexOf(extension);
      if (at < 0) return;
      list.splice(at, 1);
      if (!list.length) asked.delete(compartment);
      // Only the latest asker's going changes what the compartment holds.
      if (at === list.length) show();
    };
  };
}

/**
 * The hooks and parts for a view you own rather than one `Editor.Root` mounts; render it with the
 * view's state on every change.
 */
export function Provider({ view, state, children }: ProviderProps) {
  // The state is yours, so it is set once a render with it commits, before paint: until then the
  // parts read the one before, as the view showed it.
  const [store] = useState(() => createEditorStore(state));
  useIsomorphicLayoutEffect(() => store.set(state), [store, state]);
  const context = useMemo(() => ({ store, view, addExtension: ownerAddsPlugins, reconfigure: swapper(view) }), [store, view]);
  return <EditorContext.Provider value={context}>{children}</EditorContext.Provider>;
}
