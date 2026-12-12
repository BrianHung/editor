import { addEffects } from "@editor-components/core";
import { type EmojiStore, unifiedToNative } from "@emoji-components/core";
import { InputRule } from "prosemirror-inputrules";
import type { EditorState } from "prosemirror-state";
import { typedEmoji } from "./store";

/**
 * A shortcode at the start of a block or after a space, an inline node (a line break, which the rule
 * reads as `￼`), an opening bracket or a quote, as its closing colon is typed.
 */
const SHORTCODE = /(?<=^|[\s￼([{"'])[:：]([\p{L}\p{M}\p{N}_+\-']+)[:：]$/u;

/**
 * `:smile:` becomes 😄 when the closing colon is typed, in the store's skin tone, its transaction
 * carrying `typedEmoji` so a listener counts the use. Unknown shortcodes, and any typed before the
 * data has loaded, stay as text. Not in code.
 */
export const emojiShortcodeRule = (store: (state: EditorState) => EmojiStore | null) =>
  new InputRule(
    SHORTCODE,
    (state, match, start, end) => {
      const emojis = store(state);
      const shortcode = match[1];
      const record = shortcode === undefined ? undefined : emojis?.fromShortcode(shortcode);
      if (!emojis || !record || record.imageUrl) return null;
      const unified = emojis.withSkinTone(record.unified);
      // The rule fires on the closing colon, which isn't in the document yet; `end` is where it would go.
      return addEffects(state.tr.insertText(unifiedToNative(unified), start, end), typedEmoji.of(unified));
    },
    { inCodeMark: false },
  );
