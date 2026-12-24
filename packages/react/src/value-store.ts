import { useMemo, useRef, useSyncExternalStore } from "react";
import { useIsomorphicLayoutEffect } from "./hooks";

/**
 * A Root's value, for its parts to select their slice of: a part that selects an equal slice
 * doesn't render when the value changes.
 */
export interface ValueStore<T> {
  get(): T;
  subscribe(listener: () => void): () => void;
}

/**
 * `value` as a store that stays the same object, for a Root to put in its context. The parts under
 * it read the new value as they render with it, and the ones that didn't render hear of it before paint.
 */
export function useValueStore<T>(value: T): ValueStore<T> {
  const current = useRef(value);
  const listeners = useMemo(() => new Set<() => void>(), []);
  const store = useMemo(
    (): ValueStore<T> => ({
      get: () => current.current,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    }),
    [listeners],
  );
  // Set while rendering, as the parts in this render read it; told after, to the ones that bailed out.
  current.current = value;
  // biome-ignore lint/correctness/useExhaustiveDependencies: told each time the value changes.
  useIsomorphicLayoutEffect(() => {
    for (const listener of listeners) listener();
  }, [value, listeners]);
  return store;
}

/** `select(store.get())`, rendering again only when that isn't `equal` to what it was. */
export function useStoreSlice<T, S>(store: ValueStore<T>, select: (value: T) => S, equal: (a: S, b: S) => boolean = Object.is): S {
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
