import type { MouseEventHandler } from "react";

/** A button's `onMouseDown` for a press that leaves focus in the text, as the box's buttons do. */
export const keepFocus =
  <T extends Element>(onMouseDown?: MouseEventHandler<T>): MouseEventHandler<T> =>
  (e) => {
    e.preventDefault();
    onMouseDown?.(e);
  };
