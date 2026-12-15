import type { MouseEventHandler } from "react";

/** An `onMouseDown` for a press that leaves focus, and the selection, in the text; `onMouseDown` (a tooltip's) runs too. */
export const keepFocus =
  <T extends Element>(onMouseDown?: MouseEventHandler<T>): MouseEventHandler<T> =>
  (e) => {
    e.preventDefault();
    onMouseDown?.(e);
  };
