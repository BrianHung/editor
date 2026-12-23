import { type Completion, type CompletionContext, type CompletionResult, type CompletionSource, completionSource } from "@editor-components/autocomplete";
import { Facet, union, type Command, Compartment, StateEffect, effectListener } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";
import { type EmojiKeywords, type EmojiMatch, type EmojiRank, findEmoji } from "./search";
import { TextSelection, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { type EmojiStore, unifiedToNative } from "@emoji-components/core";
import { InputRule } from "prosemirror-inputrules";

export const insertEmoji =
  (emoji: string, range?: { from: number; to: number }): Command =>
  (state, dispatch) => {
    if (!emoji) return false;
    const { from, to } = range ?? state.selection;
    const $from = state.doc.resolve(from);
    if (!$from.sameParent(state.doc.resolve(to)) || !$from.parent.inlineContent) return false;
    if (!dispatch) return true;
    const tr = state.tr.insertText(emoji, from, to);
    tr.setSelection(TextSelection.create(tr.doc, from + emoji.length));
    dispatch(tr.scrollIntoView());
    return true;
  };

/** What `emoji` was given: its store, and whether the data waits to load until a `:` query asks for it. */
interface EmojiConfig {
  store: EmojiStore | null;
  lazy: boolean;
}

/**
 * The editor's emoji configuration: each field from the first (highest) `emoji` that sets
 * it, so a lower one that sets it too is ignored, and a store the React parts supply last.
 */
export const emojiConfig = Facet.define<{ store: EmojiStore | undefined; lazy: boolean | undefined }, EmojiConfig>({
  name: "emojiConfig",
  combine: (inputs) => ({
    store: inputs.find((input) => input.store)?.store ?? null,
    lazy: inputs.find((input) => input.lazy !== undefined)?.lazy ?? false,
  }),
});

/**
 * How the `:` list offers emoji, over `emojiCompletions`' own options: each field from the
 * first input that sets it. `useEmojiCompletions` swaps its options into `listOptions`.
 */
export const emojiCompletionConfig = Facet.define<EmojiCompletionsOptions, EmojiCompletionsOptions>({
  name: "emojiCompletionConfig",
  combine: (inputs) => Facet.combineConfig(inputs, { limit: undefined, minQuery: undefined, matchBy: undefined, rank: undefined, keywords: undefined }),
});

/** Holds a store the React parts supply (emoji-components'), below the one `emoji` was given. */
export const suppliedStore = Compartment.define("emoji-store");
/** Holds the options `useEmojiCompletions` was given. */
export const listOptions = Compartment.define("emoji-list-options");

/** An emoji, by its unified code in the skin tone it went in with, put in by the `:shortcode:` rule. */
const typedEmoji = StateEffect.define<string>({ name: "typedEmoji" });

/** The emoji data the editor's `:shortcode:` rule reads: the store `emoji` was given, else one supplied since. */
export const emojiStoreOf = (state: EditorState): EmojiStore | null => emojiConfig.get(state).store;

/** How the `:` list offers emoji, as `useEmojiCompletions` last said. */
const configuredCompletionsOf = (state: EditorState): EmojiCompletionsOptions => emojiCompletionConfig.get(state);

/** Unless `lazy`, starts loading the data once the editor is on the page, and a store supplied since as it comes. */
export const emojiPlugin = new Plugin({
  // Keyed, so two `emoji` add it once.
  key: new PluginKey("emoji"),
  view(view) {
    const load = (state: EditorState) => {
      const { store, lazy } = emojiConfig.get(state);
      // Only ahead of time: a query waits on the load itself, and meets a failure there.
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
export const recordTypedEmoji = effectListener(typedEmoji, (unified, { state }) => {
  emojiStoreOf(state)?.select(unified);
});

/** An emoji as `@editor-components/autocomplete` offers it: its shortcode as the label, and the match. */
export interface EmojiCompletion extends Completion {
  emoji?: EmojiMatch | undefined;
}

/** Options for `emojiCompletions`. */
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
  rank?: EmojiRank | undefined;
  /** More words emoji are found by, each emoji's by a shortcode of it, as an app's own search has them: `{ wink: ["smile"] }`. */
  keywords?: EmojiKeywords | undefined;
}

/** Whether the editor has `emojiCompletions`, so `useEmojiCompletions` adds no source of its own. */
export const emojiCompletionsEnabled = Facet.define<true, boolean>({ name: "emojiCompletionsEnabled", combine: (inputs) => inputs.length > 0 });

/** What a shortcode can hold; anything else after the colon (`:)`, `:-/`) is an emoticon, and offers nothing. */
const SHORTCODE_TEXT = /^[\p{L}\p{M}\p{N}_+\-']*$/u;

/**
 * The `:` completions for `@editor-components/autocomplete`, emoji matching what follows the colon,
 * best first; `options` are defaults that `useEmojiCompletions`' options win over.
 */
export function emojiCompletionSource(options: EmojiCompletionsOptions = {}): CompletionSource<EmojiCompletion> {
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
 * The `:` completions as an extension, which turns autocomplete on: `emojiCompletionSource(options)`
 * as one of its `completionSource`. Put it in the state of a view you own, where `useEmojiCompletions`
 * supplies the store and sets the options of this one, rather than adding its own.
 */
export function emojiCompletions(options: EmojiCompletionsOptions = {}) {
  return union(completionSource.of(emojiCompletionSource(options)), emojiCompletionsEnabled.of(true));
}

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
      return StateEffect.add(state.tr.insertText(unifiedToNative(unified), start, end), typedEmoji.of(unified));
    },
    { inCodeMark: false },
  );
