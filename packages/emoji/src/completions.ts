import { type Completion, type CompletionContext, type CompletionResult, type CompletionSource, completionSources } from "@editor-components/autocomplete";
import { defineFacet, union } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";
import { insertEmoji } from "./commands";
import { type EmojiKeywords, type EmojiMatch, type EmojiRanking, findEmoji } from "./search";
import { configuredCompletionsOf, emojiStoreOf } from "./store";

/** An emoji as `@editor-components/autocomplete` offers it: its shortcode as the label, and the match. */
export interface EmojiCompletion extends Completion {
  emoji?: EmojiMatch | undefined;
}

/** Options for `defineEmojiCompletions`. */
export interface EmojiCompletionsOptions {
  /** How many emoji it offers. Defaults to 8. */
  limit?: number | undefined;
  /** How many characters after the colon before it offers any. Defaults to 2, so `:D` stays text. */
  minQuery?: number | undefined;
  /**
   * What follows the colon is matched against: the shortcodes it starts (`"shortcode"`, the
   * default), or names and keywords, through the store's search engine (`"search"`, for a menu
   * that finds 😄 for `:happy`).
   */
  matchBy?: "shortcode" | "search" | undefined;
  /**
   * How emoji that match alike are ordered: `"common"` (the default), by how commonly each means
   * the query; `"shortest"`, the shortest shortcode first, as a chat app lists them; or a list of
   * shortcodes an app offers first, in its order.
   */
  rank?: EmojiRanking | undefined;
  /** More words emoji are found by, each emoji's by a shortcode of it, as an app's own search has them: `{ wink: ["smile"] }`. */
  keywords?: EmojiKeywords | undefined;
}

/** Whether the editor has `defineEmojiCompletions`, so `useEmojiCompletions` adds no source of its own. */
export const definedEmojiCompletions = defineFacet<true, boolean>({ name: "definedEmojiCompletions", combine: (inputs) => inputs.length > 0 });

/** What a shortcode can hold; anything else after the colon (`:)`, `:-/`) is an emoticon, and offers nothing. */
const SHORTCODE_TEXT = /^[\p{L}\p{M}\p{N}_+\-']*$/u;

/**
 * The `:` completions for `@editor-components/autocomplete`, emoji matching what follows the colon,
 * best first; `options` are defaults that `useEmojiCompletions`' options win over.
 */
export function emojiCompletions(options: EmojiCompletionsOptions = {}): CompletionSource<EmojiCompletion> {
  const source = (ctx: CompletionContext) => {
    const configured = configuredCompletionsOf(ctx.state);
    const limit = configured.limit ?? options.limit ?? 8;
    const minQuery = configured.minQuery ?? options.minQuery ?? 2;
    const matchBy = configured.matchBy ?? options.matchBy;
    const rank = configured.rank ?? options.rank;
    const keywords = configured.keywords ?? options.keywords;
    const at = ctx.trigger(":");
    if (!at || [...at.query].length < minQuery || !SHORTCODE_TEXT.test(at.query)) return null;
    const store = emojiStoreOf(ctx.state);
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
      const found = findEmoji(store, at.query, { limit, matchBy, rank, keywords, signal: ctx.signal });
      return Array.isArray(found) ? result(found) : found.then(result);
    };
    if (store.status() === "ready") return answer();
    return store.load().then(() => (ctx.aborted ? null : answer()));
  };
  return source;
}

/**
 * The `:` completions as an extension, which turns autocomplete on: `emojiCompletions(options)`
 * as one of its `completionSources`. Put it in the state of a view you own, where `useEmojiCompletions`
 * supplies the store and sets the options of this one, rather than adding its own.
 */
export function defineEmojiCompletions(options: EmojiCompletionsOptions = {}) {
  return union(completionSources.of(emojiCompletions(options)), definedEmojiCompletions.of(true));
}
