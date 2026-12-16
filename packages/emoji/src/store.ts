import type { EmojiStore } from "@emoji-components/core";
import { defineCompartment, defineEffect, defineFacet, facetValue, onEffect } from "@editor-components/core";
import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import type { EmojiCompletionsOptions } from "./completions";

/** What `defineEmoji` was given: its store, and whether the data waits to load until a `:` query asks for it. */
export interface EmojiConfig {
  store: EmojiStore | null;
  lazy: boolean;
}

/**
 * The editor's emoji configuration: each field from the first (highest) `defineEmoji` that sets
 * it, so a lower one that sets it too is ignored, and a store the React parts supply last.
 */
export const emojiConfig = defineFacet<{ store: EmojiStore | undefined; lazy: boolean | undefined }, EmojiConfig>({
  name: "emojiConfig",
  combine: (inputs) => ({
    store: inputs.find((input) => input.store)?.store ?? null,
    lazy: inputs.find((input) => input.lazy !== undefined)?.lazy ?? false,
  }),
});

/**
 * How the `:` list offers emoji, over `defineEmojiCompletions`' own options: each field from the
 * first input that sets it. `useEmojiCompletions` swaps its options into `listOptions`.
 */
export const completionOptions = defineFacet<EmojiCompletionsOptions, EmojiCompletionsOptions>({
  name: "emojiCompletionOptions",
  combine: (inputs) => ({
    limit: inputs.find((input) => input.limit !== undefined)?.limit,
    minQuery: inputs.find((input) => input.minQuery !== undefined)?.minQuery,
    matchBy: inputs.find((input) => input.matchBy !== undefined)?.matchBy,
    rank: inputs.find((input) => input.rank !== undefined)?.rank,
    keywords: inputs.find((input) => input.keywords !== undefined)?.keywords,
  }),
});

/** Holds a store the React parts supply (emoji-components'), below the one `defineEmoji` was given. */
export const suppliedStore = defineCompartment("emoji-store");
/** Holds the options `useEmojiCompletions` was given. */
export const listOptions = defineCompartment("emoji-list-options");

/** An emoji, by its unified code in the skin tone it went in with, put in by the `:shortcode:` rule. */
export const typedEmoji = defineEffect<string>();

/** The emoji data the editor's `:shortcode:` rule reads: the store `defineEmoji` was given, else one supplied since. */
export const emojiStoreOf = (state: EditorState): EmojiStore | null => facetValue(state, emojiConfig).store;

/** How the `:` list offers emoji, as `useEmojiCompletions` last said. */
export const configuredCompletionsOf = (state: EditorState): EmojiCompletionsOptions => facetValue(state, completionOptions);

/** Unless `lazy`, starts loading the data once the editor is on the page, and a store supplied since as it comes. */
export const emojiPlugin = new Plugin({
  // Keyed, so two `defineEmoji` add it once.
  key: new PluginKey("emoji"),
  view(view) {
    const load = (state: EditorState) => {
      const { store, lazy } = facetValue(state, emojiConfig);
      if (!lazy) store?.load().catch(() => {});
    };
    load(view.state);
    return {
      update(view, before) {
        if (emojiStoreOf(view.state) !== emojiStoreOf(before)) load(view.state);
      },
    };
  },
});

/** Each emoji the `:shortcode:` rule puts in counts as a use, as one picked from a list does. */
export const recordTypedEmoji = onEffect(typedEmoji, (unified, { state }) => {
  emojiStoreOf(state)?.select(unified);
});
