import type { EditorView } from "prosemirror-view";
import type { ComposerHandlers } from "./types";

/*
 * What the box calls lives with its view, not in its state: the app connects it as it shows the box
 * (`Composer.Root`), and a handler read when it is needed is never a stale one.
 */
const hosts = new WeakMap<EditorView, ComposerHandlers>();
const noHandlers: ComposerHandlers = {};
export const handlersOf = (view: EditorView | undefined): ComposerHandlers => (view && hosts.get(view)) || noHandlers;

/**
 * Give the box in `view` what it calls: `onSend`, `onRefused`, `onCancel`, `onEditLast`, `onFiles` and `upload`.
 * `Composer.Root` does this from its props; call it yourself for a box without React. Each handler is
 * read when it is needed, so a getter keeps one live. Returns the disconnect.
 */
export function connectComposer(view: EditorView, handlers: ComposerHandlers): () => void {
  hosts.set(view, handlers);
  return () => {
    if (hosts.get(view) === handlers) hosts.delete(view);
  };
}
