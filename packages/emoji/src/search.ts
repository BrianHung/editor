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
}

/**
 * Emoji for a query, best first: shortcodes the query starts, ranked by relevance and by how often
 * you pick them, then emoji whose name or keywords match. Colons around the query are ignored.
 * Returns nothing until the store's data has loaded, and nothing for an empty query.
 */
export function searchEmoji(store: EmojiStore, query: string, { limit = 8 }: SearchEmojiOptions = {}): EmojiMatch[] {
  const q = query.trim().replace(/^:+|:+$/g, "");
  if (!q || limit <= 0 || store.status() !== "ready") return [];
  const out: EmojiMatch[] = [];
  const seen = new Set<string>();
  const add = (unified: string, shortcode: string | undefined, match: [number, number] | null) => {
    const record = store.get(unified);
    if (!record || record.imageUrl || seen.has(record.unified) || out.length >= limit) return;
    seen.add(record.unified);
    const toned = store.withSkinTone(record.unified);
    const emoji = toned === record.unified ? record.emoji : unifiedToNative(toned);
    const code = shortcode ?? record.shortcodes[0] ?? record.name.replace(/\s+/g, "_");
    out.push({ emoji, unified: toned, name: record.name, shortcode: code, match, record });
  };
  for (const { record, shortcode, match } of store.completeShortcode(q, limit)) add(record.unified, shortcode, match);
  if (out.length < limit) {
    // The keyword engine may be asynchronous (a custom `search`); only a synchronous answer fills in here.
    const more = store.query(q, { limit });
    if (Array.isArray(more)) for (const record of more) add(record.unified, undefined, null);
  }
  return out;
}
