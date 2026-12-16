import { completionSources } from "@editor-components/autocomplete";
import { facetValue } from "@editor-components/core";
import { useCompartment, useEditorState, useExtension } from "@editor-components/react";
import { useMemo } from "react";
import type { EditorState } from "prosemirror-state";
import type { EmojiCompletionsOptions } from "@editor-components/emoji";
import { completionOptions, definedEmojiCompletions, emojiCompletions, listOptions } from "#internal";
import { useEditorEmojiStore } from "./use-editor-emoji-store";

/** Options for `useEmojiCompletions`: `emojiCompletions`' own. */
export interface UseEmojiCompletionsOptions extends EmojiCompletionsOptions {}

/** The source the hook adds, one for every component that calls it, so two add it once. */
const added = emojiCompletions();
const addedCompletions = completionSources.of(added);

/** The editor's owner put `defineEmojiCompletions()` in its state: the hook adds none of its own. */
const ownedByEditor = (state: EditorState) => facetValue(state, definedEmojiCompletions);

/**
 * Offer the `:` completions while the component is mounted, supplying emoji-components' store to
 * the editor and configuring the list with `options`.
 */
export function useEmojiCompletions({ limit, minQuery, matchBy, rank, keywords }: UseEmojiCompletionsOptions = {}): void {
  useEditorEmojiStore();
  useCompartment(
    listOptions,
    useMemo(() => completionOptions.of({ limit, minQuery, matchBy, rank, keywords }), [limit, minQuery, matchBy, rank, keywords]),
  );
  useExtension(useEditorState(ownedByEditor) ? null : addedCompletions);
}
