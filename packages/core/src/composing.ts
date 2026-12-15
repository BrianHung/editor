import { keydownHandler } from "prosemirror-keymap";
import { type Command, Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/**
 * Whether a key belongs to an IME composing text: while the view composes, and for the key that
 * commits it, which browsers send as keyCode 229 (Safari after `compositionend`). Enter then is
 * the IME's, never a split, a send or a pick.
 */
export const isComposing = (view: EditorView, event: KeyboardEvent): boolean => view.composing || event.isComposing || event.keyCode === 229;

/** prosemirror-keymap's plugin, leaving the keys of a composition to the IME. */
export function composingKeymap(bindings: Readonly<Record<string, Command>>): Plugin {
  const handle = keydownHandler(bindings);
  return new Plugin({ props: { handleKeyDown: (view, event) => !isComposing(view, event) && handle(view, event) } });
}
