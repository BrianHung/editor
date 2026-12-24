import type { MouseEventHandler, SyntheticEvent } from "react";

/** An `onMouseDown` for a press that leaves focus, and the selection, in the text; `onMouseDown` (a tooltip's) runs too. */
export const keepFocus =
  <T extends Element>(onMouseDown?: MouseEventHandler<T>): MouseEventHandler<T> =>
  (e) => {
    e.preventDefault();
    onMouseDown?.(e);
  };

/** The events a handler skips the part's own handler for: `event.preventEditorHandler()` adds one. */
const skipped = new WeakSet<object>();

/** An event a part passes to your handler first: `preventEditorHandler()` in it skips the part's own. */
export type PreventableEvent<E extends SyntheticEvent> = E & {
  /** Skip what the part does with this event (a button's action, a menu's close), keeping your handler's. */
  preventEditorHandler(): void;
};

/**
 * The app's `handler` first, then the part's `action`, unless the handler called
 * `event.preventEditorHandler()`. `preventDefault()` keeps its own meaning, the browser's.
 */
export const defaultAction =
  <E extends SyntheticEvent>(handler: ((event: PreventableEvent<E>) => void) | undefined, action: (event: E) => void) =>
  (event: E) => {
    if (handler) handler(Object.assign(event, { preventEditorHandler: () => void skipped.add(event.nativeEvent) }));
    if (!skipped.has(event.nativeEvent)) action(event);
  };

/** How a hook's `close` closes its popover: `UseFind.close`, `UseLinkPopover.close`, `UseMathEditor.close`. */
export interface CloseOptions {
  /** Give the text its focus back. Default true; false when a click went elsewhere. */
  focus?: boolean | undefined;
}
