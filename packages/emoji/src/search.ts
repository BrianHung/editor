import { type EmojiRecord, type EmojiStore, type ShortcodeCompletion, unifiedToNative } from "@emoji-components/core";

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

/** Options for `findEmoji`. */
export interface FindEmojiOptions {
  /** How many to return. Defaults to 8. */
  limit?: number | undefined;
  /**
   * What the query is matched against, as in emoji-components' suggestions: `"shortcode"`, the
   * shortcodes it starts (`:thu` → `thumbsup`), or `"search"`, names and keywords, through the
   * store's search engine (`:happy` → 😄). Defaults to `"shortcode"`.
   */
  matchBy?: "shortcode" | "search" | undefined;
}

/**
 * Emoji for a query, best first. By shortcode (the default), the shortcodes the query starts or
 * starts a word of, ranked as `byRelevance` says; by search, emoji whose names or keywords
 * match, in the store's search engine's order, or its answer later, which `signal` cancels.
 * Colons around the query are ignored. Nothing until the store's data has loaded, nor for an
 * empty query.
 */
export function findEmoji(
  store: EmojiStore,
  query: string,
  { limit = 8, matchBy = "shortcode", signal }: FindEmojiOptions & { signal?: AbortSignal | undefined },
): EmojiMatch[] | Promise<EmojiMatch[]> {
  const q = query.trim().replace(/^:+|:+$/g, "");
  if (!q || limit <= 0 || store.status() !== "ready") return [];
  if (matchBy === "shortcode") return matches(store, byRelevance(store, q)).slice(0, limit);
  const found = store.query(q, signal ? { limit, signal } : { limit });
  const all = (records: readonly EmojiRecord[]) => matches(store, records.map(searched));
  return Array.isArray(found) ? all(found) : found.then(all);
}

/** How many shortcodes `byRelevance` ranks: more than a menu shows, so every one the query starts a word of is weighed. */
const CANDIDATES = 64;

/**
 * The shortcodes `q` starts or starts a word of, as the apps rank them: the exact one first, then
 * those it starts, then those it starts a later word of (`smile` in `sweat_smile`), then those
 * found by name or keyword alone, each tier by
 * how often you pick them, then by how commonly each means the query, the store's search engine's
 * order over names and keywords (`:smi` puts 😃 and 😄, smiling in name and keyword, before 😏).
 * The engine's answer counts only when it comes at once; a slow one leaves the shortcode's order.
 */
function byRelevance(store: EmojiStore, q: string): ShortcodeCompletion[] {
  const found = store.completeShortcode(q, CANDIDATES);
  const searched = store.query(q, { limit: CANDIDATES });
  const common = new Map(Array.isArray(searched) ? searched.map((record, i) => [record.unified, i]) : []);
  const tier = ({ shortcode, match }: ShortcodeCompletion) => (!match ? 3 : shortcode === q ? 0 : match[0] === 0 ? 1 : 2);
  const usage = (c: ShortcodeCompletion) => common.get(c.record.unified) ?? CANDIDATES;
  const picks = (c: ShortcodeCompletion) => store.frequents.score(c.record.unified);
  // Stable, so the shortcode order breaks what ties are left.
  return found.sort((a, b) => tier(a) - tier(b) || picks(b) - picks(a) || usage(a) - usage(b));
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
