/** Where a query matched a label: `[from, to)` ranges in the label, for highlighting. */
export type LabelMatchRanges = readonly (readonly [number, number])[];

export interface LabelMatch {
  score: number;
  ranges: LabelMatchRanges;
}

const wordStart = (text: string, i: number) =>
  i === 0 || /[\s\-_./(]/.test(text.charAt(i - 1)) || (/[a-z]/.test(text.charAt(i - 1)) && /[A-Z]/.test(text.charAt(i)));

/** `text` in lower case, each character kept to its length ("İ" is "i", not "i̇"), so indexes stay the label's. */
const fold = (text: string) =>
  text.replace(/./gsu, (ch) => {
    const lower = ch.toLowerCase();
    return lower.length === ch.length ? lower : lower.slice(0, ch.length);
  });

/**
 * How well `query` matches `label`, or null: a prefix scores highest, then the start of a later
 * word ("list" in "Bulleted list"), then anywhere, then the query's letters in order at word starts
 * ("bl" for "Bulleted list"). Case is ignored. Shorter labels win ties.
 */
export function matchLabel(label: string, query: string): LabelMatch | null {
  return match(label, query, true);
}

/**
 * How well `query` matches one of an option's keywords, or null: as `matchLabel`, but only from the
 * start of a word, so "red" finds no "unordered" (an alias the reader never sees).
 */
export function matchKeyword(keyword: string, query: string): LabelMatch | null {
  return match(keyword, query, false);
}

function match(label: string, query: string, inside: boolean): LabelMatch | null {
  if (!query) return { score: 0, ranges: [] };
  const text = fold(label);
  const q = fold(query);
  const length = -label.length;
  if (text.startsWith(q)) return { score: 4000 + length, ranges: [[0, q.length]] };
  for (let i = text.indexOf(q, 1); i > 0; i = text.indexOf(q, i + 1)) {
    if (wordStart(label, i)) return { score: 3000 + length, ranges: [[i, i + q.length]] };
  }
  const at = inside ? text.indexOf(q) : -1;
  if (at > 0 && q.length > 1) return { score: 2000 + length, ranges: [[at, at + q.length]] };
  // Letters in order, each at a word start or right after the last one.
  const ranges: [number, number][] = [];
  let from = 0;
  for (const ch of q) {
    if (ch === " ") continue;
    let found = -1;
    for (let i = from; i < text.length; i++) {
      if (text[i] === ch && (wordStart(label, i) || ranges.at(-1)?.[1] === i)) {
        found = i;
        break;
      }
    }
    if (found < 0) return null;
    const last = ranges[ranges.length - 1];
    if (last && last[1] === found) last[1] = found + 1;
    else ranges.push([found, found + 1]);
    from = found + 1;
  }
  return { score: 1000 - ranges.length * 10 + length, ranges };
}
