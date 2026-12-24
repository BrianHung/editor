import { type Compartment, type Extension, StateEffect } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";

/**
 * What each compartment is asked to hold where it isn't what the tree gives it (`useCompartment`),
 * latest last: when the latest asker goes, the one before it holds it again.
 */
export type Asks = ReadonlyMap<Compartment, readonly Extension[]>;

export const noAsks: Asks = new Map();

/** `asks` with `extension` asked of `compartment`, latest. */
export const withAsk = (asks: Asks, compartment: Compartment, extension: Extension): Asks =>
  new Map(asks).set(compartment, [...(asks.get(compartment) ?? []), extension]);

/** `asks` without the latest ask of `extension` of `compartment`; the same map when there is none. */
export function withoutAsk(asks: Asks, compartment: Compartment, extension: Extension): Asks {
  const list = asks.get(compartment) ?? [];
  const at = list.lastIndexOf(extension);
  if (at < 0) return asks;
  const next = new Map(asks);
  if (list.length > 1) next.set(compartment, [...list.slice(0, at), ...list.slice(at + 1)]);
  else next.delete(compartment);
  return next;
}

/** What `compartment` is asked to hold now, if anything. */
export const latestAsk = (asks: Asks, compartment: Compartment): Extension | undefined => asks.get(compartment)?.at(-1);

/**
 * The compartments of a view whose state the app keeps (its own `<ProseMirror state>`), swapped in a
 * transaction (`compartment.reconfigure`) as each part asks, and given back to the one before when
 * a part lets go, or to what the tree held once none is left. Plugins and keys in a compartment
 * change once the app's dispatch settles the state (`settle`, from `@editor-components/core/binding`).
 * The parts ask from their effects and let go in cleanups, where react-prosemirror's dispatch can't
 * flush a render, so it dispatches in a microtask.
 */
export class Swaps {
  private asks: Asks = noAsks;
  /** What each compartment held before its first ask, given back once none is left. */
  private readonly trees = new Map<Compartment, Extension>();
  /** What each compartment is to hold once the microtask runs: the last asked wins. */
  private readonly pending = new Map<Compartment, Extension>();

  constructor(private readonly view: EditorView) {}

  /** Have `compartment` hold `extension`; returns how to let go. */
  ask(compartment: Compartment, extension: Extension): () => void {
    if (!this.asks.has(compartment)) {
      // A tree given back but not yet shown is still the tree.
      const tree = this.pending.get(compartment) ?? compartment.get(this.view.state);
      if (tree === undefined) return () => {};
      this.trees.set(compartment, tree);
    }
    this.asks = withAsk(this.asks, compartment, extension);
    this.show(compartment);
    return () => {
      const next = withoutAsk(this.asks, compartment, extension);
      if (next === this.asks) return;
      const before = latestAsk(this.asks, compartment);
      this.asks = next;
      // Only the latest asker's going changes what the compartment holds.
      if (!next.has(compartment) || latestAsk(next, compartment) !== before) this.show(compartment);
      if (!next.has(compartment)) this.trees.delete(compartment);
    };
  }

  /**
   * The state holds something else than the latest ask: one the app set itself (a new one for an
   * empty box), which holds none of the swaps. What it holds is the tree's now, and the ask goes in again.
   */
  restore(compartment: Compartment) {
    const holds = compartment.get(this.view.state);
    if (!this.asks.has(compartment) || holds === undefined || this.pending.has(compartment) || holds === latestAsk(this.asks, compartment)) return;
    this.trees.set(compartment, holds);
    this.show(compartment);
  }

  private show(compartment: Compartment) {
    const extension = latestAsk(this.asks, compartment) ?? this.trees.get(compartment);
    if (extension === undefined) return;
    if (!this.pending.size) queueMicrotask(() => this.flush());
    this.pending.set(compartment, extension);
  }

  private flush() {
    const { view } = this;
    for (const [compartment, extension] of this.pending) {
      this.pending.delete(compartment);
      if (!view.isDestroyed && compartment.get(view.state) !== extension) view.dispatch(StateEffect.add(view.state.tr, compartment.reconfigure(extension)));
    }
  }
}

const swaps = new WeakMap<EditorView, Swaps>();

/** The compartment swaps of a view whose state the app keeps. */
export function swapsOf(view: EditorView): Swaps {
  let found = swaps.get(view);
  if (!found) swaps.set(view, (found = new Swaps(view)));
  return found;
}
