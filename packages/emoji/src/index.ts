import { defineInputRule, definePlugin, Priority, union, withPriority } from "@editor-components/core";
import type { EmojiStore } from "@emoji-components/core";
import { emojiShortcodeRule } from "./rules";
import { emojiConfig, emojiPlugin, emojiStoreOf, listOptions, recordTypedEmoji, suppliedStore } from "./store";

export { insertEmoji } from "./commands";
export { defineEmojiCompletions, type EmojiCompletion, type EmojiCompletionsOptions } from "./completions";
export type { EmojiKeywords, EmojiMatch, EmojiRanking } from "./search";

/**
 * What the React parts swap in while they are mounted: emoji-components' store, under every
 * `defineEmoji`'s own, and `useEmojiCompletions`' options. One value, so two `defineEmoji` hold it once.
 */
const swapped = withPriority(union(suppliedStore.of(union()), listOptions.of(union())), Priority.lowest);

/** Options for `defineEmoji`. */
export interface EmojiOptions {
  /**
   * The emoji data, from `createEmojiStore()`. Leave it out in React: the menu and picker give the
   * editor emoji-components' store. Without one, shortcodes stay as text.
   */
  store?: EmojiStore | undefined;
  /**
   * Load the data when a `:` query first asks for it (`:sm`, with `defineEmojiCompletions`), rather than
   * once the editor is on the page, for an editor on every screen (a message composer) that mostly
   * goes without emoji. A `:shortcode:` typed before the data is in stays as text.
   */
  lazy?: boolean | undefined;
}

/**
 * Emoji as plain text: `:smile:` turns into 😄 as its closing colon is typed. Offer them after `:`
 * with `defineEmojiCompletions`, and insert one with `insertEmoji` from a picker.
 */
export function defineEmoji({ store, lazy }: EmojiOptions = {}) {
  return union(
    emojiConfig.of({ store, lazy }),
    swapped,
    definePlugin(emojiPlugin),
    defineInputRule(() => emojiShortcodeRule(emojiStoreOf)),
    recordTypedEmoji,
  );
}
