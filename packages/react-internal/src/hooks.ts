import { useEffect, useLayoutEffect, useRef } from "react";

/** `useLayoutEffect` in a browser, `useEffect` on a server, where React 18 warns about a layout effect it can't run. */
export const useIsomorphicLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/**
 * `value` as of the last committed render, for a callback that runs later (a key, a listener) to
 * read: a render React throws away never sets it. React's `useEffectEvent`, where it is stable; a
 * callback that takes the view is `useEditorEventCallback`'s.
 */
export function useLatest<T>(value: T): { readonly current: T } {
  const latest = useRef(value);
  useIsomorphicLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

/**
 * Two arrays with `Object.is` items, or two plain objects with the same keys and `Object.is` values:
 * a reader's few fields, read again into a new object. Instances of a class (a state, a node) are
 * equal only to themselves.
 */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => Object.is(item, b[i]));
  if (!isPlain(a) || !isPlain(b)) return false;
  const entries = Object.entries(a);
  return entries.length === Object.keys(b).length && entries.every(([k, v]) => Object.hasOwn(b, k) && Object.is(v, b[k]));
}

function isPlain(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
