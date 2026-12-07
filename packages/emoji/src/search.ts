import { type EmojiRecord, type EmojiStore, unifiedToNative } from "@emoji-components/core";

/** One emoji a search found. */
export interface EmojiMatch {
  /** The emoji as text, in the store's skin tone: `"👍🏽"`. */
  emoji: string;
  /** Its code points, in that tone: `"1f44d-1f3fd"`. */
  unified: string;
  /** Its name: `"thumbs up"`. */
  name: string;
  /** The shortcode the query matched, else its first: `"thumbsup"`. */
  shortcode: string;
  /** Where in `shortcode` the query matched, `[start, end)`: `[0, 6]` for `thumbs`. Null when it matched the name or a keyword. */
  match: [number, number] | null;
  /** Its record in the store, untoned: what emoji-components' menus draw. */
  record: EmojiRecord;
}

/** Options for `searchEmoji`. */
export interface SearchEmojiOptions {
  /** How many to return. Defaults to 8. */
  limit?: number;
  /**
   * What the query is matched against, as in emoji-components' suggestions: `"shortcode"`, the
   * shortcodes it starts (`:thu` → `thumbsup`), or `"search"`, names and keywords, through the
   * store's search engine (`:happy` → 😄). Defaults to `"shortcode"`.
   */
  matchBy?: "shortcode" | "search";
}

/** `searchEmoji`, with an `AbortSignal` for a search engine that answers later, whose answer it returns. @internal */
export function findEmoji(
  store: EmojiStore,
  query: string,
  { limit = 8, matchBy = "shortcode", signal }: SearchEmojiOptions & { signal?: AbortSignal },
): EmojiMatch[] | Promise<EmojiMatch[]> {
  const q = query.trim().replace(/^:+|:+$/g, "");
  if (!q || limit <= 0 || store.status() !== "ready") return [];
  if (matchBy === "shortcode") return matches(store, store.completeShortcode(q, limit));
  const found = store.query(q, { limit, signal });
  const all = (records: readonly EmojiRecord[]) => matches(store, records.map(searched));
  return Array.isArray(found) ? all(found) : found.then(all);
}

/** A record found by name or keyword: shown by its first shortcode, with nothing in it marked, as emoji-components shows it. */
const searched = (record: EmojiRecord) => ({ record, shortcode: undefined, match: null });

/**
 * The found records as matches, in the store's skin tone, each once, leaving out custom emoji, which
 * are images rather than text.
 */
function matches(store: EmojiStore, found: readonly { record: EmojiRecord; shortcode: string | undefined; match: [number, number] | null }[]): EmojiMatch[] {
  const out: EmojiMatch[] = [];
  const seen = new Set<string>();
  for (const { record, shortcode, match } of found) {
    if (record.imageUrl || seen.has(record.unified)) continue;
    seen.add(record.unified);
    const toned = store.withSkinTone(record.unified);
    const emoji = toned === record.unified ? record.emoji : unifiedToNative(toned);
    const code = shortcode ?? record.shortcodes[0] ?? record.name.replace(/\s+/g, "_");
    out.push({ emoji, unified: toned, name: record.name, shortcode: code, match, record });
  }
  return out;
}

/**
 * Emoji for a query, best first. By shortcode (the default), the shortcodes the query starts,
 * ranked by relevance and by how often you pick them; by search, emoji whose names or keywords
 * match, in the store's search engine's order. Colons around the query are ignored. Returns
 * nothing until the store's data has loaded, for an empty query, and, by search, from a search
 * engine that answers later (a custom `search` returning a promise; `emojiCompletions` waits for it).
 */
export function searchEmoji(store: EmojiStore, query: string, options: SearchEmojiOptions = {}): EmojiMatch[] {
  const controller = new AbortController();
  const found = findEmoji(store, query, { ...options, signal: controller.signal });
  if (Array.isArray(found)) return found;
  controller.abort();
  found.catch(() => {});
  return [];
}
