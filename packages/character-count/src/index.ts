import { type Extension, Facet, plugin, imeCompositionOf, leafText, type Reader } from "@editor-components/core";
import { isRemoteTransaction, isHistoryTransaction } from "@editor-components/core/binding";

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
 * What counts: the text, with a leaf that reads as text counted as it reads (`leafText`: a
 * mention's "@Ada", an equation's TeX), a line break as one character, and other leaves (an image, a
 * divider) as nothing. Blocks don't add characters between them, but do separate words.
 */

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

/**
 * Counts per node. An edit makes new nodes only along its path, so the blocks it didn't touch keep
 * theirs, and a keystroke counts one textblock again and adds up its ancestors' children.
 */
const counted = new WeakMap<Node, CharacterCount>();

function countNode(node: Node): CharacterCount {
  let count = counted.get(node);
  if (count) return count;
  if (node.isTextblock) {
    const size = node.content.size;
    count = countString(node.textBetween(0, size, undefined, leafText), node.textBetween(0, size, " ", leafText));
  } else if (node.isLeaf) {
    const text = leafText(node);
    count = countString(text, text);
  } else {
    // Blocks don't add characters between them, and do separate words: a container's count is its children's.
    count = { characters: 0, words: 0 };
    for (let i = 0; i < node.childCount; i++) {
      const child = countNode(node.child(i));
      count.characters += child.characters;
      count.words += child.words;
    }
  }
  counted.set(node, count);
  return count;
}

function countText(doc: Node, range?: { from: number; to: number }): CharacterCount {
  if (!range || (range.from === 0 && range.to === doc.content.size)) return countNode(doc);
  const { from, to } = range;
  return countString(doc.textBetween(from, to, undefined, leafText), doc.textBetween(from, to, " ", leafText));
}

function selectionCountOf(state: EditorState): CharacterCount {
  const total = { characters: 0, words: 0 };
  for (const { $from, $to } of state.selection.ranges) {
    const { characters, words } = countText(state.doc, { from: $from.pos, to: $to.pos });
    total.characters += characters;
    total.words += words;
  }
  return total;
}

/** The most characters and words a document may have; null for no limit. */
interface Limits {
  maxCharacters: number | null;
  maxWords: number | null;
}

const lowest = (values: (number | undefined)[]) => {
  const given = values.filter((v): v is number => v !== undefined);
  return given.length ? Math.min(...given) : null;
};

/** The limits from every `characterCount`: the lowest of each holds. */
const characterCountFacet: Facet<CharacterCountOptions, Limits> = Facet.define<CharacterCountOptions, Limits>({
  name: "characterCount",
  combine: (options) => ({ maxCharacters: lowest(options.map((o) => o.maxCharacters)), maxWords: lowest(options.map((o) => o.maxWords)) }),
  enables: (self) => plugin.compute([self], (ctx) => limitPlugin(ctx.facet(self))),
});

/** Whether `count` is within `limits`. */
const within = (count: CharacterCount, { maxCharacters, maxWords }: Limits) =>
  (maxCharacters === null || count.characters <= maxCharacters) && (maxWords === null || count.words <= maxWords);

/**
 * The filter that turns down a change taking the document past a limit, except one that doesn't add
 * to a count over it, another peer's, an IME's composition, or an undo or redo: refused, it would
 * stay the history's next step, and nothing before it could be undone either.
 */
function limitPlugin(limits: Limits): Plugin[] {
  if (limits.maxCharacters === null && limits.maxWords === null) return [];
  return [
    new Plugin({
      filterTransaction(tr, state) {
        if (!tr.docChanged || isRemoteTransaction(tr, state) || imeCompositionOf(tr) !== null || isHistoryTransaction(tr, state)) return true;
        const after = countText(tr.doc);
        if (within(after, limits)) return true;
        // Each count on its own: one already over its limit may not grow, the other may grow to its own.
        const before = countText(state.doc);
        const { maxCharacters, maxWords } = limits;
        return within(after, {
          maxCharacters: maxCharacters === null ? null : Math.max(maxCharacters, before.characters),
          maxWords: maxWords === null ? null : Math.max(maxWords, before.words),
        });
      },
    }),
  ];
}

/** Options for `characterCount`. */
export interface CharacterCountOptions {
  /**
   * The most characters the document may have; typing past it does nothing. None by default. Text
   * an input method composes is never refused, so a composition can end past it.
   */
  maxCharacters?: number | undefined;
  /** The most words the document may have; typing past it does nothing. None by default. */
  maxWords?: number | undefined;
}

/** A document's count and limits, and the selection's count. */
export interface CharacterCountState extends CharacterCount {
  /** The selection's count, or null when nothing is selected. */
  selection: CharacterCount | null;
  /** The limit from `characterCount({ maxCharacters })`, or null. */
  maxCharacters: number | null;
  /** The limit from `characterCount({ maxWords })`, or null. */
  maxWords: number | null;
}

const sameCount = (a: CharacterCount | null, b: CharacterCount | null) => a === b || (!!a && !!b && a.characters === b.characters && a.words === b.words);

/**
 * The count of an editor's document and selection, and its limits. A reader: in React,
 * `useEditorState(characterCountOf)` re-renders only when a count or a limit changes.
 */
export const characterCountOf: Reader<CharacterCountState> = Object.assign(
  (state: EditorState): CharacterCountState => {
    const { characters, words } = countText(state.doc);
    const { maxCharacters, maxWords } = characterCountFacet.get(state);
    return { characters, words, selection: state.selection.empty ? null : selectionCountOf(state), maxCharacters, maxWords };
  },
  {
    equal: (a: CharacterCountState, b: CharacterCountState) =>
      sameCount(a, b) && sameCount(a.selection, b.selection) && a.maxCharacters === b.maxCharacters && a.maxWords === b.maxWords,
  },
);

/**
 * A cap on the characters or words a document has (`maxCharacters`, `maxWords`), which
 * `characterCountOf` reports. Counting needs no extension:
 * `characterCount.countText(state.doc)`.
 */
export function characterCount(options: CharacterCountOptions = {}): Extension {
  return characterCountFacet.of(options);
}

/**
 * The characters and words of a document, or of the part of it in `range`. Pure: the same document
 * gives the same count. A whole document is counted block by block, and a block that didn't change
 * isn't counted again.
 */
characterCount.countText = countText;

/** The characters and words in the selection (every range of it, for a selection of table cells); zero when it is empty. */
characterCount.selectionOf = selectionCountOf;
