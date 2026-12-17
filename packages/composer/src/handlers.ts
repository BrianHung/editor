import type { EditorView } from "prosemirror-view";
import type { ComposerHandlers } from "./types";
import { composerViewOf } from "./view";

/*
 * What the box calls lives with its view, not in its state: the app connects it as it shows the box
 * (`Composer.Root`), and a handler read when it is needed is never a stale one.
 */
const noHandlers: ComposerHandlers = {};
export const handlersOf = (view: EditorView | undefined): ComposerHandlers => (view && composerViewOf(view)?.handlers) || noHandlers;

/**
 * Give the box in `view` what it calls: `onSend`, `onRefused`, `onCancel`, `onEditLast`, `onFiles` and `upload`.
 * `Composer.Root` does this from its props; call it yourself for a box without React. Each handler is
 * read when it is needed, so a getter keeps one live. Returns the disconnect.
 */
export function connectComposer(view: EditorView, handlers: ComposerHandlers): () => void {
  const composer = composerViewOf(view);
  if (!composer) return () => {};
  composer.handlers = handlers;
  composer.resume();
  return () => {
    if (composer.handlers === handlers) composer.handlers = null;
  };
}
