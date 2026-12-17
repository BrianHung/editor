import { facetValue, type Phrases, phrases } from "@editor-components/core";
import { translate } from "@editor-components/core/internal";
import { useCallback, useContext, useSyncExternalStore } from "react";
import { EditorContext, type EditorStore } from "./context";

/** Says a phrase in the editor's words: `say("Copy code")`, `say("$1 of $2", 3, 12)`. */
export type Say = (english: string, ...insert: unknown[]) => string;

const none: readonly Phrases[] = [];
const unchanging = () => () => {};
const noStore: EditorStore | null = null;

/**
 * A function that says a phrase as the nearest editor's `phrases` translate it, as `phrase(state, …)`
 * does: the same translation for node views, plugin views and React parts. Outside an editor, and
 * for phrases no translation has, it says the English. The component re-renders only when the
 * translations change.
 */
export function usePhrase(): Say {
  const store = useContext(EditorContext)?.store ?? noStore;
  const read = () => (store ? facetValue(store.get(), phrases) : none);
  const records = useSyncExternalStore(store ? store.subscribe : unchanging, read, read);
  return useCallback<Say>((english, ...insert) => translate(records, english, insert), [records]);
}
