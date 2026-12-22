import { inputRule, plugins, Prec, union } from "@editor-components/core";
import type { EmojiStore } from "@emoji-components/core";
import { emojiShortcodeRule } from "./rules";
import { emojiConfig, emojiPlugin, emojiStoreOf, listOptions, recordTypedEmoji, suppliedStore } from "./store";
import { insertEmoji } from "./commands";

export { emojiCompletions, type EmojiCompletion, type EmojiCompletionsOptions } from "./completions";
export type { EmojiKeywords, EmojiMatch, EmojiRank } from "./search";

/**
 * What the React parts swap in while they are mounted: emoji-components' store, under every
 * `emoji`'s own, and `useEmojiCompletions`' options. One value, so two `emoji` hold it once.
 */
const swapped = Prec.lowest(union(suppliedStore.of(union()), listOptions.of(union())));

/** Options for `emoji`. */
export interface EmojiOptions {
  /**
   * The emoji data, from `createEmojiStore()`. Leave it out in React: the menu and picker give the
   * editor emoji-components' store. Without one, shortcodes stay as text.
   */
  store?: EmojiStore | undefined;
  /**
   * Load the data when a `:` query first asks for it (`:sm`, with `emojiCompletions`), rather than
   * once the editor is on the page, for an editor on every screen (a message composer) that mostly
   * goes without emoji. A `:shortcode:` typed before the data is in stays as text.
   */
  lazy?: boolean | undefined;
}

/**
 * Emoji as plain text: `:smile:` turns into 😄 as its closing colon is typed. Offer them after `:`
 * with `emojiCompletions`, and insert one with `emoji.insert` from a picker.
 */
export function emoji({ store, lazy }: EmojiOptions = {}) {
  return union(
    emojiConfig.of({ store, lazy }),
    swapped,
    plugins.of(emojiPlugin),
    inputRule.of(() => emojiShortcodeRule(emojiStoreOf)),
    recordTypedEmoji,
  );
}

/**
 * Put an emoji in as text, in place of `range` (a `:` completion's query) if given, else the
 * selection. The emoji takes the marks of the text it joins.
 */
emoji.insert = insertEmoji;
