import { completionSources } from "@editor-components/autocomplete";
import { useExtension } from "@editor-components/react";
import { useMemo } from "react";
import { type EmojiCompletionsOptions, emojiCompletions } from "@editor-components/emoji";
import { useEditorEmojiStore } from "./store";

/**
 * The `:` completions while the component is mounted: `emojiCompletions` added to the editor's
 * autocomplete, with emoji-components' store supplied to it. Show them with
 * `@editor-components/autocomplete/react`'s `useAutocomplete`.
 */
export function useEmojiCompletions({ limit = 8, minQuery = 2 }: EmojiCompletionsOptions = {}): void {
  useEditorEmojiStore();
  useExtension(useMemo(() => completionSources.of(emojiCompletions({ limit, minQuery })), [limit, minQuery]));
}
