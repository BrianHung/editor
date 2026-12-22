import { Facet, facetValue } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";

/** A block from another editor's clipboard, as every source has it: an id, and the source's name for its kind. */
export interface PastedBlock {
  id: string;
  /** The source's name for its kind: `"to_do"`, `"equation"`. */
  type: string;
}

/** What a parser writes its HTML with, in the document being pasted into, for any source's `Block`. */
export interface PastedBlockContext<Block extends PastedBlock = PastedBlock> {
  /** A new element with these attributes and children. */
  el(tag: string, attrs?: Record<string, string>, ...children: (Node | string)[]): HTMLElement;
  /** The blocks under it, each written once. */
  children(block: Block): Node[];
}

/**
 * The editors whose own clipboard format for blocks `clipboard` reads before their HTML, by
 * name: each source's block, and what its parsers write with. A source is merged in here by the
 * entry that reads it (`declare module "@editor-components/extensions/clipboard"`), so a parser of
 * one is typed by its own block and the others' stay as they are, and read by a
 * `clipboard.sourceReader` entry.
 */
// biome-ignore lint/suspicious/noEmptyInterface: each source's entry merges itself in.
export interface PasteSources {}

/** A source in `PasteSources`. */
export type PasteSource = keyof PasteSources;

/** How one kind of `Source`'s block is pasted: `clipboard.blockParser.of({ source: "wiki", type: "equation", toHTML })`. */
export interface PastedBlockParser<Source extends PasteSource> {
  /** The clipboard format it reads. */
  source: Source;
  /** The kind it reads, the source's name for it: `"to_do"`, `"callout"`. */
  type: string;
  /** For a kind of list item: the list a run of them goes in, whose items `toHTML` gives. */
  list?: ((ctx: PasteSources[Source]["context"]) => HTMLElement) | undefined;
  /** The block as HTML this editor's schema parses; none leaves it out. */
  toHTML(block: PasteSources[Source]["block"], ctx: PasteSources[Source]["context"]): Node[];
}

/** How one kind of inline placeholder in `Source`'s text is pasted: a date, an equation, by the source's annotation for it. */
export interface PastedInlineParser<Source extends PasteSource> {
  /** The clipboard format it reads. */
  source: Source;
  /** The source's annotation for it. */
  annotation: string;
  /** The node it becomes, from the annotation's argument; null leaves it as text. */
  toHTML(arg: unknown, ctx: PasteSources[Source]["context"]): Node | null;
}

// Each kind of parser by source, so a facet holds any source's, typed by its `source`, and
// `clipboard.parsersOf` returns one source's by indexing, which stays open to a source merged in later.
type BlockParsers = { [Source in PasteSource]: PastedBlockParser<Source> };
type InlineParsers = { [Source in PasteSource]: PastedInlineParser<Source> };

// The facets' types, named, so their declarations read `PasteSource` where an app's sources are
// merged in, not the sources this package's own build saw.
export interface PastedBlockParserFacet extends Facet<BlockParsers[PasteSource], readonly BlockParsers[PasteSource][]> {}
export interface PastedInlineParserFacet extends Facet<InlineParsers[PasteSource], readonly InlineParsers[PasteSource][]> {}
export interface PasteSourceReaderFacet extends Facet<PasteSourceReader<PasteSource>, readonly PasteSourceReader<PasteSource>[]> {}

/**
 * How blocks copied from another editor are pasted, by source and kind, highest priority first. Each
 * package parses the kinds its nodes stand for; a kind none parses is its words as a paragraph, then
 * the blocks under it.
 */
export const pastedBlockParser: PastedBlockParserFacet = Facet.define({ name: "pastedBlockParser" });

/** How another editor's inline placeholders are pasted; one none parses is written as text: an equation's TeX, a date's day. */
export const pastedInlineParser: PastedInlineParserFacet = Facet.define({ name: "pastedInlineParser" });

/** The parsers of one source, highest priority first, which its reader writes each block through. */
export interface PasteSourceParsers<Source extends PasteSource> {
  blocks: readonly BlockParsers[Source][];
  inlines: readonly InlineParsers[Source][];
}

/**
 * How `clipboard` reads one source's own clipboard format, before the HTML beside it:
 * `clipboard.sourceReader.of({ source: "wiki", type: "text/x-wiki", toHTML })`.
 */
export interface PasteSourceReader<Source extends PasteSource> {
  /** The source, whose parsers `toHTML` is given. */
  source: Source;
  /** The clipboard type its data is on: `"text/x-wiki-blocks"`. */
  type: string;
  /**
   * The data as HTML in `doc` that this editor's schema parses, each block through the parsers
   * `clipboard.parsersOf(state, source)` gives; null when it isn't the source's, which leaves the paste to the
   * next reader.
   */
  toHTML(data: string, doc: Document, state: EditorState): string | null;
}

/** The sources a paste is read from before its HTML, highest priority first; the first whose data is on the clipboard and reads wins. */
export const pasteSourceReader: PasteSourceReaderFacet = Facet.define({ name: "pasteSourceReader" });

/** The parsers `state` has for `source`, highest priority first. */
export const parsersOf = <Source extends PasteSource>(state: EditorState, source: Source): PasteSourceParsers<Source> => ({
  blocks: facetValue(state, pastedBlockParser).filter((parser: { source: PasteSource }): parser is BlockParsers[Source] => parser.source === source),
  inlines: facetValue(state, pastedInlineParser).filter((parser: { source: PasteSource }): parser is InlineParsers[Source] => parser.source === source),
});
