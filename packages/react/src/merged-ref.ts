import { type RefCallback, useCallback } from "react";

/** A ref a part sets: a callback (a state setter too) or an object, as React 18 and 19 both type them. */
export type SetRef<T> = RefCallback<T> | { current: T | null } | null | undefined;

/** Give `node` to a ref of either kind. */
export function setRef<T>(ref: SetRef<T>, node: T | null) {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

/**
 * One ref that sets both a part's own (an object, or a state setter) and the one passed to it. It
 * changes only when one of them does, so React doesn't call it again on every render.
 */
export function useMergedRef<T>(own: SetRef<T>, passed: SetRef<T>): RefCallback<T> {
  return useCallback(
    (node: T | null) => {
      setRef(own, node);
      setRef(passed, node);
    },
    [own, passed],
  );
}
