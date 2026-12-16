import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

/** `useLayoutEffect` in a browser, `useEffect` on a server, where React 18 warns about a layout effect it can't run. */
export const useIsomorphicLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/**
 * `value` as of the last committed render, for a callback that runs later (a key, a listener) to
 * read: a render React throws away never sets it. React's `useEffectEvent`, where it is stable.
 */
export function useLatest<T>(value: T): RefObject<T> {
  const latest = useRef(value);
  useIsomorphicLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}
