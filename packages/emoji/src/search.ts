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

/**
 * How emoji that match alike are ordered: by search, all those found; by shortcode, those in one
 * tier (the exact shortcode, those it starts, ...), after those you pick most.
 * - `"common"`: by how commonly each means the query, the store's search engine's order (`:smi`
 *   puts 😃 and 😄, smiling in name and keyword, before 😏).
 * - `"shortest"`: the shortest shortcode first, then alphabetically, as a chat app lists them
 *   (`:smi`: smile, smirk, smiley, smile_cat).
 * - a list of shortcodes: these first, in its order, as an app ranks the emoji it offers; the rest
 *   as `"common"`.
 */
export type EmojiRanking = "common" | "shortest" | readonly string[];

/**
 * More words emoji are found by, each emoji's by one of its shortcodes, as an app's own search has
 * them: `{ wink: ["smile"] }` finds 😉 for `:smi`. A query finds the words it starts.
 */
export type EmojiKeywords = Readonly<Record<string, readonly string[]>>;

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
  /** How emoji that match alike are ordered. Defaults to `"common"`. */
  rank?: EmojiRanking | undefined;
  /** More words emoji are found by than the data's own. */
  keywords?: EmojiKeywords | undefined;
}

/**
 * Emoji for a query, best first. By shortcode (the default), the shortcodes the query starts or
 * starts a word of, then those found by keyword, ranked as `byRelevance` says; by search, emoji
 * whose names or keywords match, ordered by `rank`, or its answer later, which `signal` cancels.
 * Colons around the query are ignored. Nothing until the store's data has loaded, nor for an
 * empty query.
 */
export function findEmoji(
  store: EmojiStore,
  query: string,
  { limit = 8, matchBy = "shortcode", rank = "common", keywords, signal }: FindEmojiOptions & { signal?: AbortSignal | undefined },
): EmojiMatch[] | Promise<EmojiMatch[]> {
  const q = query.trim().replace(/^:+|:+$/g, "");
  if (!q || limit <= 0 || store.status() !== "ready") return [];
  const keyworded = keywordHits(store, q.toLowerCase(), keywords);
  if (matchBy === "shortcode") return matches(store, byRelevance(store, q, rank, keyworded)).slice(0, limit);
  // A ranking can lift what the engine puts past `limit`, so it is asked for at least as many as are weighed.
  const asked = Math.max(limit, CANDIDATES);
  const found = store.query(q, signal ? { limit: asked, signal } : { limit: asked });
  const all = (records: readonly EmojiRecord[]) => {
    const pool = [...records, ...keyworded].map(searched);
    const engine = new Map(pool.map((match, i) => [match, i]));
    return matches(store, pool.sort(byRank(rank, (match) => engine.get(match) ?? 0))).slice(0, limit);
  };
  return Array.isArray(found) ? all(found) : found.then(all);
}

/** How many shortcodes `byRelevance` ranks: more than a menu shows, so every one the query starts a word of is weighed. */
const CANDIDATES = 64;

/** The records `keywords` finds for `q`, a word of theirs starting with it. */
function keywordHits(store: EmojiStore, q: string, keywords: EmojiKeywords | undefined): EmojiRecord[] {
  if (!keywords) return [];
  const found: EmojiRecord[] = [];
  for (const [code, words] of Object.entries(keywords)) {
    const record = words.some((word) => word.toLowerCase().startsWith(q)) ? store.fromShortcode(code) : undefined;
    if (record) found.push(record);
  }
  return found;
}

/** A match to rank: its record, and the shortcode it was found by, if any. */
type Ranked = { record: EmojiRecord; shortcode: string | undefined };

/** What a record is shown by: its first shortcode, else its name as one. */
const nameOf = (record: EmojiRecord) => record.shortcodes[0] ?? record.name.replace(/\s+/g, "_");
const codeOf = ({ record, shortcode }: Ranked) => shortcode ?? nameOf(record);

/** An order for matches alike in all else, as `rank` says; `common` is how commonly each means the query, lowest first. */
function byRank<T extends Ranked>(rank: EmojiRanking, common: (match: T) => number): (a: T, b: T) => number {
  const byCommon = (a: T, b: T) => common(a) - common(b);
  if (rank === "common") return byCommon;
  if (rank === "shortest") return (a, b) => codeOf(a).length - codeOf(b).length || codeOf(a).localeCompare(codeOf(b));
  const at = new Map(rank.map((code, i) => [code, i]));
  const place = ({ record }: T) => Math.min(rank.length, ...record.shortcodes.map((code) => at.get(code) ?? rank.length));
  return (a, b) => place(a) - place(b) || byCommon(a, b);
}

/**
 * The shortcodes `q` starts or starts a word of, as the apps rank them: the exact one first, then
 * those it starts, then those it starts a later word of (`smile` in `sweat_smile`), then those
 * found by name or keyword alone (`keyworded`'s too), each tier by how often you pick them, then as
 * `rank` says, its `"common"` the store's search engine's order over names and keywords. The
 * engine's answer counts only when it comes at once; a slow one leaves the shortcode's order.
 */
function byRelevance(store: EmojiStore, q: string, rank: EmojiRanking, keyworded: readonly EmojiRecord[]): ShortcodeCompletion[] {
  const found = [...store.completeShortcode(q, CANDIDATES), ...keyworded.map((record) => ({ record, shortcode: nameOf(record), match: null }))];
  const searched = store.query(q, { limit: CANDIDATES });
  const common = new Map(Array.isArray(searched) ? searched.map((record, i) => [record.unified, i]) : []);
  const tier = ({ shortcode, match }: ShortcodeCompletion) => (!match ? 3 : shortcode === q ? 0 : match[0] === 0 ? 1 : 2);
  const picks = (c: ShortcodeCompletion) => store.frequents.score(c.record.unified);
  const order = byRank<ShortcodeCompletion>(rank, (c) => common.get(c.record.unified) ?? CANDIDATES);
  // Stable, so the shortcode order breaks what ties are left.
  return found.sort((a, b) => tier(a) - tier(b) || picks(b) - picks(a) || order(a, b));
}

/** A record found by name or keyword: shown by its first shortcode, with nothing in it marked, as emoji-components shows it. */
const searched = (record: EmojiRecord): Ranked & { match: null } => ({ record, shortcode: undefined, match: null });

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
    const code = shortcode ?? nameOf(record);
    out.push({ emoji, unified: toned, name: record.name, shortcode: code, match, record });
  }
  return out;
}
