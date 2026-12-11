import { completionSources } from "@editor-components/autocomplete";
import { facetValue } from "@editor-components/core";
import { useCommandEffect, useEditorState, useExtension } from "@editor-components/react";
import type { EditorState } from "prosemirror-state";
import { configureEmojiCompletions, type EmojiCompletionsOptions, emojiCompletions } from "@editor-components/emoji";
import { isEmojiCompletions } from "#internal";
import { useEditorEmojiStore } from "./use-editor-emoji-store";

/** Options for `useEmojiCompletions`: `emojiCompletions`' own. */
export interface UseEmojiCompletionsOptions extends EmojiCompletionsOptions {}

/** The source the hook adds, one for every component that calls it, so two add it once. */
const added = emojiCompletions();
const addedCompletions = completionSources.of(added);

/** The editor's owner put `emojiCompletions()` in its state: the hook adds none of its own. */
const ownedByEditor = (state: EditorState) => facetValue(state, completionSources).some((source) => source !== added && isEmojiCompletions(source));

/**
 * The `:` completions while the component is mounted, ready from the first `:xx`: emoji-components'
 * store is supplied to the editor as the component mounts (with `defineEmoji({ lazy: true })` too,
 * whose data then loads on that first query), and `options` say how the list offers emoji
 * (`configureEmojiCompletions`), again whenever they change. Under `Editor.Root` it adds
 * `emojiCompletions()` to the editor's autocomplete; under `Editor.Provider`, put that in the view's
 * state, and the hook supplies and configures it. Show the list with `useEmojiMenu()` or
 * autocomplete's `useAutocomplete()`.
 */
export function useEmojiCompletions({ limit, minQuery, matchBy }: UseEmojiCompletionsOptions = {}): void {
  useEditorEmojiStore();
  useCommandEffect(() => configureEmojiCompletions({ limit, minQuery, matchBy }), [limit, minQuery, matchBy]);
  useExtension(useEditorState(ownedByEditor) ? null : addedCompletions);
}
