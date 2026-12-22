import { useCommandEffect, useEditorView } from "@editor-components/react";
import { useEffect } from "react";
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
  // Let the list go only when it goes, not when its name changes (a submenu's), so the text never
  // points nowhere between. From a passive effect, after React's commit, which a dispatch would flush inside.
  useEffect(() => (view ? () => void (view.isDestroyed || autocompletion.setList(null, { ifCurrent: id })(view.state, view.dispatch)) : undefined), [view, id]);
}
