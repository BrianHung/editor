import { type Ref, type RefCallback, useCallback } from "react";

/**
 * One ref that sets both a part's own (an object, or a state setter) and the one passed to it. It
 * changes only when one of them does, so React doesn't call it again on every render.
 */
export function useMergedRef<T>(own: Ref<T> | undefined, passed: Ref<T> | undefined): RefCallback<T> {
  return useCallback(
    (node: T | null) => {
      setRef(own, node);
      setRef(passed, node);
    },
    [own, passed],
  );
}

function setRef<T>(ref: Ref<T> | undefined, node: T | null) {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}
