import type { MouseEventHandler, SyntheticEvent } from "react";

/** An `onMouseDown` for a press that leaves focus, and the selection, in the text; `onMouseDown` (a tooltip's) runs too. */
export const keepFocus =
  <T extends Element>(onMouseDown?: MouseEventHandler<T>): MouseEventHandler<T> =>
  (e) => {
    e.preventDefault();
    onMouseDown?.(e);
  };

/** The app's `handler`, then the part's `action` as the default it can prevent with `preventDefault()`. */
export const defaultAction =
  <E extends SyntheticEvent>(handler: ((event: E) => void) | undefined, action: (event: E) => void) =>
  (event: E) => {
    handler?.(event);
    if (!event.defaultPrevented) action(event);
  };

/** How a hook's `close` closes its popover: `UseFind.close`, `UseLinkPopover.close`, `UseMathEditor.close`. */
export interface CloseOptions {
  /** Give the text its focus back. Default true; false when a click went elsewhere. */
  focus?: boolean | undefined;
}
