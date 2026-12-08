import { completionSources } from "@editor-components/autocomplete";
import { useExtension } from "@editor-components/react";
import { useMemo } from "react";
import { type EmojiCompletionsOptions, emojiCompletions } from "@editor-components/emoji";
import { useEditorEmojiStore } from "./use-editor-emoji-store";

/** Options for `useEmojiCompletions`: `emojiCompletions`' own. */
export interface UseEmojiCompletionsOptions extends EmojiCompletionsOptions {}

/**
 * The `:` completions while the component is mounted: `emojiCompletions` added to the editor's
 * autocomplete, with emoji-components' store supplied to it. Show them with
 * `@editor-components/autocomplete/react`'s `useAutocomplete`.
 */
export function useEmojiCompletions({ limit, minQuery, matchBy }: UseEmojiCompletionsOptions = {}): void {
  useEditorEmojiStore();
  useExtension(useMemo(() => completionSources.of(emojiCompletions({ limit, minQuery, matchBy })), [limit, minQuery, matchBy]));
}
