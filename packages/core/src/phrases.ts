import type { EditorState } from "prosemirror-state";
import { Facet, facetValue } from "./facet";

// Words, as CodeMirror's: the English at the call site is the key, so English needs no setup and no
// catalogue of keys; a translation is a facet input, so it reaches node views, `toDOM`, plugin views
// and announcements as well as React parts.

/** A translation: each English phrase, as the editor writes it, and what to show instead. */
export type Phrases = Readonly<Record<string, string>>;

/**
 * Translations, as CodeMirror's `EditorState.phrases`: `phrases.of({ Bold: "Fett" })`. The first
 * input that has a phrase wins, so a higher-precedence record overrides a lower one.
 */
export const phrases = Facet.define<Phrases>({ name: "phrases" });

const has = Object.prototype.hasOwnProperty;

/** `english` in the first of `records` that translates it, with `insert` in place of `$1`, `$2`…. */
export function translate(records: readonly Phrases[], english: string, insert: readonly unknown[]): string {
  let text = english;
  for (const record of records) {
    const found = has.call(record, english) ? record[english] : undefined;
    if (found !== undefined) {
      text = found;
      break;
    }
  }
  if (!insert.length) return text;
  return text.replace(/\$(\$|\d*)/g, (marker, index: string) => {
    if (index === "$") return "$";
    const n = +(index || 1);
    return !n || n > insert.length ? marker : String(insert[n - 1]);
  });
}

/**
 * `english` as the editor of `state` says it: its translation in the `phrases` facet, else the
 * English. Further arguments replace `$1`, `$2`…, a lone `$` is `$1`, and `$$` is a dollar sign:
 * `phrase(state, "$1 of $2", 3, 12)`.
 */
export function phrase(state: EditorState, english: string, ...insert: unknown[]): string {
  return translate(facetValue(state, phrases), english, insert);
}
