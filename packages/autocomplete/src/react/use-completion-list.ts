import { useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useLayoutEffect } from "react";
import { setCompletionList } from "@editor-components/autocomplete";

/** Options for `useCompletionList`. */
export interface UseCompletionListOptions {
  /** The listbox's id, which the text's `aria-controls` names. */
  id: string;
  /** The listbox's `aria-label`, which announcements say: "Blocks, 12 results". */
  label?: string;
  /** The list moves its own highlight and picks with its own keys (`setCompletionList`'s `ownKeys`). */
  ownKeys?: boolean;
}

/**
 * While the component is mounted, the listbox `id` is the list on screen: the React way to call
 * `setCompletionList`, for a list of your own. `Autocomplete.List` calls it.
 */
export function useCompletionList({ id, label, ownKeys = false }: UseCompletionListOptions): void {
  const view = useEditorView();
  useLayoutEffect(() => {
    if (view) later(view, setCompletionList(id, { ownKeys, label }));
  }, [view, id, ownKeys, label]);
  // Let the list go only when it goes, not when its name changes (a submenu's), so the text never points nowhere between.
  useLayoutEffect(() => (view ? () => later(view, setCompletionList(null, { ifCurrent: id })) : undefined), [view, id]);
}

/** After React's commit: a dispatch now would flush a render inside this one. Still before a key can come. */
function later(view: EditorView, command: Command) {
  queueMicrotask(() => {
    if (!view.isDestroyed) command(view.state, view.dispatch);
  });
}
