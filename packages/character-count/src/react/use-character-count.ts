import { type CharacterCountState, characterCountOf } from "@editor-components/character-count";
import { useEditorState } from "@editor-components/react";

const sameCount = (a: { characters: number; words: number } | null, b: { characters: number; words: number } | null) =>
  a === b || (!!a && !!b && a.characters === b.characters && a.words === b.words);

const same = (a: CharacterCountState, b: CharacterCountState) =>
  sameCount(a, b) && sameCount(a.selection, b.selection) && a.maxCharacters === b.maxCharacters && a.maxWords === b.maxWords;

/** What `useCharacterCount` returns: `characterCountOf` the editor's state. */
export interface UseCharacterCount extends CharacterCountState {}

/**
 * The characters and words of the document and of its selection, with `defineCharacterCount`'s
 * limits, re-rendering only when one of them changes.
 */
export function useCharacterCount(): UseCharacterCount {
  return useEditorState(characterCountOf, same);
}
