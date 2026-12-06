import { type CharacterCountState, characterCountState } from "@editor-components/character-count";
import { useEditorState } from "@editor-components/react";

const sameCount = (a: { characters: number; words: number } | null, b: { characters: number; words: number } | null) =>
  a === b || (!!a && !!b && a.characters === b.characters && a.words === b.words);

const same = (a: CharacterCountState, b: CharacterCountState) =>
  sameCount(a, b) && sameCount(a.selection, b.selection) && a.maxCharacters === b.maxCharacters && a.maxWords === b.maxWords;

/**
 * The characters and words of the document in the nearest `<Editor.Root>` and of its selection, and
 * the limits from `defineCharacterCount`, as `characterCountState` reads them. The component
 * re-renders only when one of them changes, not on every keystroke that moves the cursor.
 *
 * ```tsx
 * const { characters, maxCharacters } = useCharacterCount();
 * return <span>{characters}/{maxCharacters}</span>;
 * ```
 */
export function useCharacterCount(): CharacterCountState {
  return useEditorState(characterCountState, same);
}
