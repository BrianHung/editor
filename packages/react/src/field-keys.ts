import { ariaKeyShortcuts as ariaKeys, isComposingKey as composingKey, watchCompositions } from "@editor-components/core";

/**
 * Whether a key belongs to an IME composition, from the event alone: what a text field of the app's
 * own asks before it acts on Enter, so it agrees with the library's fields. Core's, typed here
 * because core's is not public.
 */
export const isComposingKey: (event: KeyboardEvent) => boolean = composingKey;

/** Keys as ProseMirror names them (`Mod-Shift-b`), as `aria-keyshortcuts` writes them (`Meta+Shift+B`). */
export const ariaKeyShortcuts: (keys: readonly string[]) => string = ariaKeys;

/** A key event as a field's handler gets it. */
export interface FieldKeyEvent {
  readonly nativeEvent: KeyboardEvent;
  readonly currentTarget: EventTarget & Element;
}

/**
 * The keydown handler of a text field outside the editor's text (a link's, an equation's, find's):
 * the app's `onKeyDown` first, then the part's `own`, unless the app's handler prevented the key or
 * the key belongs to an IME composition, when `pass` gets it instead. Every such field takes its
 * keys through here, so none acts on the Enter that commits Japanese text.
 */
export function fieldKeyDown<E extends FieldKeyEvent>(
  user: ((event: E) => void) | undefined,
  own: (event: E) => void,
  pass?: (event: E) => void,
): (event: E) => void {
  return (event) => {
    // A composition's first key comes before its end, so the end is watched for in time.
    watchCompositions(event.currentTarget.ownerDocument);
    user?.(event);
    if (isComposingKey(event.nativeEvent) || event.nativeEvent.defaultPrevented) pass?.(event);
    else own(event);
  };
}
