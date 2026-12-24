import { characterCount } from "@editor-components/character-count";
import { useCharacterCount } from "@editor-components/character-count/react";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { cn } from "@/lib/utils";
import { editorText } from "@/components/editor-text";

const LIMIT = 280;

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

const extension = union(basicSetup(), editorText, characterCount({ maxCharacters: LIMIT }));

/** The count under the text: the selection's while there is one, else the document's, and what is left. */
function Count() {
  const { characters, words, selection, maxCharacters } = useCharacterCount();
  const remaining = maxCharacters === null ? null : maxCharacters - characters;
  const shown = selection ?? { characters, words };
  return (
    <p aria-live="polite" className="flex w-full max-w-xl justify-between text-muted-foreground text-xs tabular-nums">
      <span>
        {selection ? "Selected: " : ""}
        {count(shown.characters, "character")}, {count(shown.words, "word")}
      </span>
      <span className={cn(remaining !== null && remaining <= 20 && "text-destructive")}>
        {characters}/{LIMIT}
      </span>
    </p>
  );
}

export function CharacterCountDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Type here: the count follows, and typing stops at 280 characters. Select some words to count them.</p>"
    >
      <Editor.Content aria-label="Character count demo" className="w-full max-w-xl" />
      <Count />
    </Editor.Root>
  );
}
