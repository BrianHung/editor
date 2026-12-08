import { useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { useLayoutEffect } from "react";
import { setCompletionList } from "@editor-components/autocomplete";

/** Options for `useCompletionList`. */
export interface UseCompletionListOptions {
  /** The listbox's id, which the text's `aria-controls` names. */
  id: string;
  /** The list moves its own highlight and picks with its own keys (`setCompletionList`'s `ownKeys`). */
  ownKeys?: boolean;
}

/**
 * While the component is mounted, the listbox `id` is the list on screen: the React way to call
 * `setCompletionList`, for a list of your own. `Autocomplete.Root` calls it.
 */
export function useCompletionList({ id, ownKeys = false }: UseCompletionListOptions): void {
  const view = useEditorView();
  useLayoutEffect(() => {
    if (!view) return;
    // After React's commit: a dispatch now would flush a render inside this one. Still before a key can come.
    const later = (command: Command) =>
      queueMicrotask(() => {
        if (!view.isDestroyed) command(view.state, view.dispatch);
      });
    later(setCompletionList(id, { ownKeys }));
    return () => later(setCompletionList(null, { ifCurrent: id }));
  }, [view, id, ownKeys]);
}
