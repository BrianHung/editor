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
 * In your handler for a part's event, skip the part's own handler for it: `onClick={(e) =>
 * preventEditorHandler(e)}`. The event's `preventEditorHandler()` does the same.
 */
export const preventEditorHandler = (event: SyntheticEvent): void => void skipped.add(event.nativeEvent);

/** `event`, able to skip the part's handler for it. */
export const preventable = <E extends SyntheticEvent>(event: E): PreventableEvent<E> =>
  Object.assign(event, { preventEditorHandler: () => preventEditorHandler(event) });

/**
 * Whether a handler skipped the part's own: it called `preventEditorHandler()`, or prevented the
 * event's default, which a part never acts against either.
 */
export const skipsEditorHandler = (event: SyntheticEvent): boolean => skipped.has(event.nativeEvent) || event.defaultPrevented;

/**
 * The app's `handler` first, then the part's `action`, unless the handler called
 * `event.preventEditorHandler()` or prevented the event's default.
 */
export const defaultAction =
  <E extends SyntheticEvent>(handler: ((event: E) => void) | undefined, action: (event: E) => void) =>
  (event: E) => {
    if (handler) handler(preventable(event));
    if (!skipsEditorHandler(event)) action(event);
  };

/** How a hook's `close` closes its popover: `UseFind.close`, `UseLinkPopover.close`, `UseMathEditor.close`. */
export interface CloseOptions {
  /** Give the text its focus back. Default true; false when a click went elsewhere. */
  focus?: boolean | undefined;
}
