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
 * owner's to reconfigure. Run from the parts' effects, after React commits. When the owner sets a
 * state of its own (a new one for an empty box), which holds none of the swaps, `restore` swaps the
 * latest ask in again, and takes what that state holds as the tree's.
 */
function swapper(view: EditorView | null) {
  const asked = new Map<Compartment, { tree: Extension; list: Extension[] }>();
  const show = (compartment: Compartment, { list, tree }: { tree: Extension; list: Extension[] }) =>
    void (view && !view.isDestroyed && compartment.swap(list[list.length - 1] ?? tree)(view.state, view.dispatch, view));
  const reconfigure = (compartment: Compartment, extension: Extension) => {
    if (!view || view.isDestroyed) return () => {};
    const tree = asked.has(compartment) ? undefined : compartment.get(view.state);
    if (tree !== undefined) asked.set(compartment, { tree, list: [] });
    const held = asked.get(compartment);
    if (!held) return () => {};
    const { list } = held;
    list.push(extension);
    show(compartment, held);
    return () => {
      const at = list.lastIndexOf(extension);
      if (at < 0) return;
      list.splice(at, 1);
      if (!list.length) asked.delete(compartment);
      // Only the latest asker's going changes what the compartment holds.
      if (at === list.length) show(compartment, held);
    };
  };
  const restore = () => {
    if (!view || view.isDestroyed) return;
    for (const [compartment, held] of asked) {
      const holds = compartment.get(view.state);
      if (holds === undefined || holds === held.list[held.list.length - 1]) continue;
      held.tree = holds;
      show(compartment, held);
    }
  };
  return { reconfigure, restore };
}

/**
 * The hooks and parts for a view you own rather than one `Editor.Root` mounts; render it with the
 * view's state on every change.
 */
export function Provider({ view, state, children }: ProviderProps) {
  // The state is yours, so it is set once a render with it commits, before paint: until then the
  // parts read the one before, as the view showed it.
  const [store] = useState(() => createEditorStore(state));
  const { reconfigure, restore } = useMemo(() => swapper(view), [view]);
  useIsomorphicLayoutEffect(() => {
    store.set(state);
    restore();
  }, [store, state, restore]);
  const context = useMemo(() => ({ store, view, addExtension: ownerAddsPlugins, reconfigure }), [store, view, reconfigure]);
  return <EditorContext.Provider value={context}>{children}</EditorContext.Provider>;
}
