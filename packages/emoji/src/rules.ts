import { closeTrigger } from "@editor-components/extensions/trigger";
import type { EmojiStore } from "@emoji-components/core";
import { InputRule } from "prosemirror-inputrules";
import type { EditorState } from "prosemirror-state";

/** A shortcode at the start of a block or after a space or an opening bracket, as its closing colon is typed. */
const SHORTCODE = /(?<=^|[\s([{"'])[:：]([\p{L}\p{M}\p{N}_+\-']+)[:：]$/u;

/**
 * `:smile:` becomes 😄 when the closing colon is typed, in the store's skin tone, and counts as a
 * use of it. Unknown shortcodes, and any typed before the data has loaded, stay as text. Not in code.
 */
export const emojiShortcodeRule = (store: (state: EditorState) => EmojiStore | null) =>
  new InputRule(
    SHORTCODE,
    (state, match, start, end) => {
      const emojis = store(state);
      const record = emojis?.fromShortcode(match[1]!);
      if (!emojis || !record || record.imageUrl) return null;
      const emoji = emojis.select(emojis.withSkinTone(record.unified))?.emoji;
      if (!emoji) return null;
      // The rule fires on the closing colon, which isn't in the document yet; `end` is where it would go.
      return closeTrigger(state.tr.insertText(emoji, start, end));
    },
    { inCodeMark: false },
  );
