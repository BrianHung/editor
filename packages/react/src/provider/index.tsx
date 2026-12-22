import { type Compartment, Effect, type Extension } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useMemo, useState } from "react";
import { createEditorStore, EditorContext } from "../context";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { type Asks, latestAsk, noAsks, withAsk, withoutAsk } from "../root/asks";

/** Props for `Editor.Provider`. */
export interface ProviderProps {
  /** The view you mounted, or null before it is. */
  view: EditorView | null;
  /** The view's state, as you render it: a new one on every transaction. */
  state: EditorState;
  /** The parts and hooks that read the view. */
  children?: ReactNode | undefined;
}

const ownerAddsPlugins = () => {
  throw editorError(
    "react/extension-under-provider",
    "Under <Editor.Provider>, the view's owner makes its plugins: put the extension in its state rather than adding it with useExtension.",
  );
};

/**
 * `useCompartment` under a view you own: the compartment reconfigured in a transaction
 * (`compartment.reconfigure`) as each part asks, latest last, and given back to the one before when a
 * part lets go, or to what the tree held once none is left. Plugins and keys in it change once the
 * owner's dispatch settles the state (`settle`, from `@editor-components/core/binding`). Asked from
 * the parts' layout effects, it dispatches in a microtask after React commits, as React asks of a
 * dispatch it can't flush mid-commit: an owner's dispatch (react-prosemirror's) renders the new state
 * at once with `flushSync`. When the owner sets a state of its own (a new one for an empty box), which
 * holds none of the swaps, `restore` swaps the latest ask in again, and takes what that state holds
 * as the tree's.
 */
function swapper(view: EditorView | null) {
  let asks: Asks = noAsks;
  // What each compartment held before its first ask, given back once none is left.
  const trees = new Map<Compartment, Extension>();
  const live = () => view !== null && !view.isDestroyed;
  // What each compartment is to hold once React has committed: the last asked wins.
  const pending = new Map<Compartment, Extension>();
  const flush = () => {
    for (const [compartment, extension] of pending) {
      pending.delete(compartment);
      if (view && live() && compartment.get(view.state) !== extension) view.dispatch(Effect.add(view.state.tr, compartment.reconfigure(extension)));
    }
  };
  const show = (compartment: Compartment) => {
    const extension = latestAsk(asks, compartment) ?? trees.get(compartment);
    if (extension === undefined) return;
    if (!pending.size) queueMicrotask(flush);
    pending.set(compartment, extension);
  };
  const reconfigure = (compartment: Compartment, extension: Extension) => {
    if (!view || !live()) return () => {};
    if (!asks.has(compartment)) {
      // A tree given back but not yet shown is still the tree.
      const tree = pending.get(compartment) ?? compartment.get(view.state);
      if (tree === undefined) return () => {};
      trees.set(compartment, tree);
    }
    asks = withAsk(asks, compartment, extension);
    show(compartment);
    return () => {
      const next = withoutAsk(asks, compartment, extension);
      if (next === asks) return;
      const before = latestAsk(asks, compartment);
      asks = next;
      // Only the latest asker's going changes what the compartment holds.
      if (!asks.has(compartment) || latestAsk(asks, compartment) !== before) show(compartment);
      if (!asks.has(compartment)) trees.delete(compartment);
    };
  };
  const restore = () => {
    if (!view || !live()) return;
    for (const compartment of asks.keys()) {
      const holds = compartment.get(view.state);
      if (holds === undefined || pending.has(compartment) || holds === latestAsk(asks, compartment)) continue;
      trees.set(compartment, holds);
      show(compartment);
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
