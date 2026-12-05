import { defineInputRule, definePlugin, union } from "@editor-components/core";
import type { EmojiStore } from "@emoji-components/core";
import { emojiShortcodeRule } from "./rules";
import { emojiStorePlugin, getEmojiStore } from "./store";

export { insertEmoji } from "./commands";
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
  /** The `:` menu's name in `defineTrigger({ chars })`, which an emoticon (`:)`) closes. Defaults to `"emoji"`. */
  trigger?: string;
}

/**
 * Emoji as plain text: `:smile:` turns into 😄 as its closing colon is typed. Insert one with
 * `insertEmoji` from a `:` menu or a picker; find them with `searchEmoji`.
 */
export function defineEmoji({ store, trigger = "emoji" }: EmojiOptions = {}) {
  return union(
    definePlugin(emojiStorePlugin(store ?? null, trigger)),
    defineInputRule(() => emojiShortcodeRule(getEmojiStore)),
  );
}
