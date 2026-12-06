import { defineFacet, definePlugin, type Extension, type Facet, facetValue, isRemoteTransaction } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";

/** How many characters and words some text has. */
export interface CharacterCount {
  /** Characters as people count them: an emoji or an accented letter is one. */
  characters: number;
  /** Words, by the language's own word breaks, so text without spaces (Japanese, Chinese) counts too. */
  words: number;
}

/*
 * What counts: the text, with a leaf that reads as text (a mention, an equation) counted as it reads
 * (`leafText`: a mention's "@Ada"), a line break as one character, and other leaves (an image, a
 * divider) as nothing. Blocks don't add characters between them, but do separate words.
 */
const leafText = (leaf: Node) => leaf.type.spec.leafText?.(leaf) ?? (leaf.type.spec.linebreakReplacement ? "\n" : "");

const segmenter = (granularity: "grapheme" | "word") =>
  typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity }) : null;
const graphemes = segmenter("grapheme");
const wordBreaks = segmenter("word");

function countString(chars: string, words: string): CharacterCount {
  let characters = 0;
  if (graphemes) for (const _ of graphemes.segment(chars)) characters++;
  else characters = [...chars].length;
  let count = 0;
  if (wordBreaks) {
    for (const segment of wordBreaks.segment(words)) if (segment.isWordLike) count++;
  } else count = words.split(/\s+/).filter(Boolean).length;
  return { characters, words: count };
}

/** Counts per document, so a doc that didn't change isn't counted again. */
const counted = new WeakMap<Node, CharacterCount>();

/**
 * The characters and words of a document, or of the part from `from` to `to`. Pure: the same
 * document gives the same count, and a whole document's count is kept until it changes.
 */
export function countText(doc: Node, from = 0, to = doc.content.size): CharacterCount {
  const whole = from === 0 && to === doc.content.size;
  const known = whole ? counted.get(doc) : undefined;
  if (known) return known;
  const count = countString(doc.textBetween(from, to, undefined, leafText), doc.textBetween(from, to, " ", leafText));
  if (whole) counted.set(doc, count);
  return count;
}

/** The characters and words in the selection (every range of it, for a selection of table cells); zero when it is empty. */
export function countSelection(state: EditorState): CharacterCount {
  const total = { characters: 0, words: 0 };
  for (const { $from, $to } of state.selection.ranges) {
    const { characters, words } = countText(state.doc, $from.pos, $to.pos);
    total.characters += characters;
    total.words += words;
  }
  return total;
}

/** The most characters the editor takes, from `defineCharacterCount({ limit })`; null for none. */
export const characterLimit: Facet<number, number | null> = defineFacet<number, number | null>({
  static: true,
  name: "characterLimit",
  // The lowest limit asked for holds.
  combine: (limits) => (limits.length ? Math.min(...limits) : null),
  enables: definePlugin((ctx) => limitPlugin(ctx.facet(characterLimit))),
});

/** The limit of an editor's state, or null when it has none. */
export const limitOf = (state: EditorState): number | null => facetValue(state, characterLimit);

/**
 * A change that would take the document past `limit` characters doesn't happen: typing stops at the
 * limit, and a paste that goes past it is turned down whole. A change that shortens a document
 * already over it (one loaded that way) goes through, as does one not made by the person typing
 * (`addToHistory: false`, or another peer's: refusing it would leave this copy of the document
 * different from everyone else's).
 */
function limitPlugin(limit: number | null): Plugin[] {
  if (limit === null) return [];
  return [
    new Plugin({
      filterTransaction(tr, state) {
        if (!tr.docChanged || tr.getMeta("addToHistory") === false || isRemoteTransaction(tr)) return true;
        const after = countText(tr.doc).characters;
        return after <= limit || after <= countText(state.doc).characters;
      },
    }),
  ];
}

/** Options for `defineCharacterCount`. */
export interface CharacterCountOptions {
  /** The most characters the document may have; typing past it does nothing. None by default. */
  limit?: number;
}

/**
 * A count of the characters and words, and with `limit`, a cap on them. Counting needs no extension
 * (`countText(state.doc)`); add this for the limit, and so `useCharacterCount` knows it.
 */
export function defineCharacterCount({ limit }: CharacterCountOptions = {}): Extension<never, never> {
  return limit === undefined ? definePlugin([]) : characterLimit.of(limit);
}
