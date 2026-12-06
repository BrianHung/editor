import { shallowEqual, useEditorState } from "@editor-components/react";
import { type CharacterCount, countSelection, countText, limitOf } from "@editor-components/character-count";
import type { EditorState } from "prosemirror-state";

/** The count of the nearest `<Editor.Root>`'s document, and of its selection. */
export interface UseCharacterCount extends CharacterCount {
  /** The selection's count, or null when nothing is selected. */
  selection: CharacterCount | null;
  /** The limit from `defineCharacterCount({ limit })`, or null. */
  limit: number | null;
  /** Characters left before the limit, or null without one. */
  remaining: number | null;
}

const select = (state: EditorState) => {
  const doc = countText(state.doc);
  const selection = state.selection.empty ? null : countSelection(state);
  const limit = limitOf(state);
  return {
    characters: doc.characters,
    words: doc.words,
    selectionCharacters: selection?.characters ?? -1,
    selectionWords: selection?.words ?? -1,
    limit,
  };
};

/**
 * The characters and words of the document in the nearest `<Editor.Root>`, and of the selection.
 * The component re-renders only when a count changes, not on every keystroke that moves the cursor.
 *
 * ```tsx
 * const { characters, limit } = useCharacterCount();
 * return <span>{characters}/{limit}</span>;
 * ```
 */
export function useCharacterCount(): UseCharacterCount {
  const count = useEditorState(select, shallowEqual);
  return {
    characters: count.characters,
    words: count.words,
    selection: count.selectionCharacters < 0 ? null : { characters: count.selectionCharacters, words: count.selectionWords },
    limit: count.limit,
    remaining: count.limit === null ? null : count.limit - count.characters,
  };
}
