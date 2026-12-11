import { defineInputRule, definePlugin, union } from "@editor-components/core";
import type { EmojiStore } from "@emoji-components/core";
import { emojiShortcodeRule } from "./rules";
import { emojiConfig, emojiPlugin, emojiStoreOf, recordTypedEmoji } from "./store";

export { insertEmoji } from "./commands";
export { defineEmojiCompletions, type EmojiCompletion, type EmojiCompletionsOptions } from "./completions";
export { type EmojiMatch, type SearchEmojiOptions, searchEmoji } from "./search";
export { configureEmojiCompletions, emojiStoreOf, supplyEmojiStore } from "./store";

/** Options for `defineEmoji`. */
export interface EmojiOptions {
  /**
   * The emoji data, from `createEmojiStore()`. Leave it out in React: the menu and picker give the
   * editor emoji-components' store. Without one, shortcodes stay as text.
   */
  store?: EmojiStore;
  /**
   * Load the data when a `:` query first asks for it (`:sm`, with `defineEmojiCompletions`), rather than
   * once the editor is on the page, for an editor on every screen (a message composer) that mostly
   * goes without emoji. A `:shortcode:` typed before the data is in stays as text.
   */
  lazy?: boolean;
}

/**
 * Emoji as plain text: `:smile:` turns into 😄 as its closing colon is typed. Offer them after `:`
 * with `defineEmojiCompletions`, insert one with `insertEmoji` from a picker, and find them with `searchEmoji`.
 */
export function defineEmoji({ store, lazy }: EmojiOptions = {}) {
  return union(
    emojiConfig.of({ store: store ?? null, lazy: !!lazy }),
    definePlugin(emojiPlugin),
    defineInputRule(() => emojiShortcodeRule(emojiStoreOf)),
    recordTypedEmoji,
  );
}
