import type { Completion, CompletionContext, CompletionResult, CompletionSource } from "@editor-components/autocomplete";
import type { EditorView } from "prosemirror-view";
import { insertEmoji } from "./commands";
import { type EmojiMatch, findEmoji, type SearchEmojiOptions } from "./search";
import { getEmojiStore } from "./store";

/** An emoji as `@editor-components/autocomplete` offers it: its shortcode as the label, and the match. */
export interface EmojiCompletion extends Completion {
  emoji?: EmojiMatch;
}

/** Options for `emojiCompletions`. */
export interface EmojiCompletionsOptions {
  /** How many emoji it offers. Defaults to 8. */
  limit?: number;
  /** How many characters after the colon before it offers any. Defaults to 2, so `:D` stays text. */
  minQuery?: number;
  /**
   * What follows the colon is matched against: the shortcodes it starts (`"shortcode"`, the
   * default), or names and keywords (`"search"`, for a menu like Notion's or Slack's that finds 😄
   * for `:happy`). See `searchEmoji`.
   */
  matchBy?: SearchEmojiOptions["matchBy"];
}

/** What a shortcode can hold; anything else after the colon (`:)`, `:-/`) is an emoticon, and offers nothing. */
const SHORTCODE_TEXT = /^[\p{L}\p{M}\p{N}_+\-']*$/u;

/**
 * The `:` completions, for `@editor-components/autocomplete`: emoji whose shortcodes (or, by
 * search, names and keywords) match what follows the colon, best first. Picking one counts it as
 * used and inserts it. Offers nothing for an emoticon (`:)`), so the keys after one reach the
 * editor, and loads the data, then answers, when it hasn't loaded yet.
 */
export function emojiCompletions({ limit = 8, minQuery = 2, matchBy }: EmojiCompletionsOptions = {}): CompletionSource<EmojiCompletion> {
  return (ctx: CompletionContext) => {
    const at = ctx.trigger(":");
    if (!at || [...at.query].length < minQuery || !SHORTCODE_TEXT.test(at.query)) return null;
    const store = getEmojiStore(ctx.state);
    if (!store) return null;
    const result = (found: readonly EmojiMatch[]): CompletionResult<EmojiCompletion> => ({
      from: at.from,
      queryFrom: at.queryFrom,
      // Already ranked by the store: by relevance, and by how often each is picked.
      filter: false,
      options: found.map((match) => ({
        label: match.shortcode,
        emoji: match,
        apply: (view: EditorView, _: EmojiCompletion, from: number, to: number) => {
          store.select(match.unified);
          insertEmoji(match.emoji, { from, to })(view.state, view.dispatch);
        },
      })),
    });
    const answer = () => {
      const found = findEmoji(store, at.query, { limit, matchBy, signal: ctx.signal });
      return Array.isArray(found) ? result(found) : found.then(result);
    };
    if (store.status() === "ready") return answer();
    return store.load().then(() => (ctx.aborted ? null : answer()));
  };
}
