import { defineInputRule, definePlugin, union } from "@editor-components/core";
import type { EmojiStore } from "@emoji-components/core";
import { emojiShortcodeRule } from "./rules";
import { emojiStorePlugin, getEmojiStore } from "./store";

export { insertEmoji } from "./commands";
export { type EmojiCompletion, type EmojiCompletionsOptions, emojiCompletions } from "./completions";
export { emojiShortcodeRule } from "./rules";
export { type EmojiMatch, type SearchEmojiOptions, searchEmoji } from "./search";
export { getEmojiStore, supplyEmojiStore } from "./store";
export { createEmojiStore, type EmojiRecord, type EmojiSelection, type EmojiStore, type EmojiStoreOptions, type SkinToneValue } from "@emoji-components/core";

/** Options for `defineEmoji`. */
export interface EmojiOptions {
  /**
   * The emoji data, from `createEmojiStore()`. Leave it out in React: the menu and picker give the
   * editor emoji-components' store. Without one, shortcodes stay as text.
   */
  store?: EmojiStore;
}

/**
 * Emoji as plain text: `:smile:` turns into 😄 as its closing colon is typed. Offer them after `:`
 * with `emojiCompletions`, insert one with `insertEmoji` from a picker, and find them with `searchEmoji`.
 */
export function defineEmoji({ store }: EmojiOptions = {}) {
  return union(
    definePlugin(emojiStorePlugin(store ?? null)),
    defineInputRule(() => emojiShortcodeRule(getEmojiStore)),
  );
}
