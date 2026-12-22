import { useCommandEffect, useEditorView, useIsomorphicLayoutEffect } from "@editor-components/react";
import { autocompletion } from "@editor-components/autocomplete";

/** Options for `useCompletionList`. */
export interface UseCompletionListOptions {
  /** The listbox's id, which the text's `aria-controls` names. */
  id: string;
  /** The listbox's `aria-label`, which announcements say: "Blocks, 12 results". */
  label?: string | undefined;
  /** The list moves its own highlight and picks with its own keys (`autocompletion.setList`'s `ownKeys`). */
  ownKeys?: boolean | undefined;
  /** How many options a row holds in a grid (`autocompletion.setList`'s `columns`); 1, a list, by default. */
  columns?: number | undefined;
}

/**
 * While the component is mounted, the listbox `id` is the list on screen: the React way to call
 * `autocompletion.setList`, for a list of your own. `Autocomplete.List` calls it.
 */
export function useCompletionList({ id, label, ownKeys = false, columns = 1 }: UseCompletionListOptions): void {
  const view = useEditorView();
  useCommandEffect(() => autocompletion.setList(id, { ownKeys, label, columns }), [id, ownKeys, label, columns]);
  // The list goes when it unmounts or its id changes. A pick unmounts it inside the pick's own
  // dispatch, which React is still committing, so the editor's dispatch waits for a microtask, as
  // useCommandEffect's does; queued from a layout cleanup, it runs before the next list's.
  useIsomorphicLayoutEffect(() => {
    if (!view) return;
    return () =>
      queueMicrotask(() => {
        if (!view.isDestroyed) autocompletion.setList(null, { ifCurrent: id })(view.state, view.dispatch);
      });
  }, [view, id]);
}
