import { useRef, useState, useSyncExternalStore } from "react";
import { shallowEqual, useIsomorphicLayoutEffect } from "./hooks";

/**
 * A Root's value, for its parts to select their slice of: a part that selects an equal slice
 * doesn't render when the value changes.
 */
export interface ValueStore<T> {
  get(): T;
  subscribe(listener: () => void): () => void;
}

/**
 * `value` as a store that stays the same object, for a Root to put in its context, kept as
 * react-prosemirror keeps its state: the value being rendered, which the parts in this render read,
 * apart from the one last committed. A render React throws away leaves the committed value as it
 * was, and the rendered one goes back to it in a microtask. The parts that didn't render hear of a
 * new value before paint.
 */
export function useValueStore<T>(value: T): ValueStore<T> {
  const [store] = useState(() => new Store(value));
  store.render(value);
  useIsomorphicLayoutEffect(() => store.commit(value), [value, store]);
  return store;
}

/** A value being rendered and the one committed. */
class Store<T> implements ValueStore<T> {
  private rendering: T;
  private committed: T;
  private readonly listeners = new Set<() => void>();

  constructor(value: T) {
    this.rendering = this.committed = value;
  }

  get = () => this.rendering;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Set while rendering, as the parts in this render read it. */
  render(value: T) {
    this.rendering = value;
    if (value !== this.committed)
      queueMicrotask(() => {
        this.rendering = this.committed;
      });
  }

  commit(value: T) {
    const changed = value !== this.committed;
    this.rendering = this.committed = value;
    if (changed) for (const listener of this.listeners) listener();
  }
}

/** `select(store.get())`, rendering again only when that isn't `equal` to what it was: shallowly, unless given. */
export function useStoreSlice<T, S>(store: ValueStore<T>, select: (value: T) => S, equal: (a: S, b: S) => boolean = shallowEqual): S {
  const last = useRef<{ value: T; select: (value: T) => S; slice: S } | null>(null);
  const read = () => {
    const value = store.get();
    if (last.current?.value === value && last.current.select === select) return last.current.slice;
    const slice = select(value);
    const kept = last.current && equal(last.current.slice, slice) ? last.current.slice : slice;
    last.current = { value, select, slice: kept };
    return kept;
  };
  return useSyncExternalStore(store.subscribe, read, read);
}
