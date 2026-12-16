import { defineFacet, type Facet, facetValue } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";

/** A block from another editor's clipboard, as every source has it: an id, and the source's name for its kind. */
export interface PastedBlock {
  id: string;
  /** The source's name for its kind: Notion's `"to_do"`, `"equation"`. */
  type: string;
}

/** What a parser writes its HTML with, in the document being pasted into, for any source's `Block`. */
export interface PastedBlockContext<Block extends PastedBlock = PastedBlock> {
  /** A new element with these attributes and children. */
  el(tag: string, attrs?: Record<string, string>, ...children: (Node | string)[]): HTMLElement;
  /** The blocks under it, each written once. */
  children(block: Block): Node[];
}

/** A block of Notion's, as its clipboard JSON has it, read as untrusted: what isn't as Notion writes it is left out. */
export interface NotionBlock extends PastedBlock {
  properties?: Record<string, unknown> | undefined;
  format?: Record<string, unknown> | undefined;
  /** The ids of the blocks under it. */
  content?: string[] | undefined;
}

/** What a parser of Notion's blocks writes with: rich-text properties too. */
export interface NotionBlockContext extends PastedBlockContext<NotionBlock> {
  /** A rich-text property (`"title"`, `"caption"`) as inline nodes: marks, links, colors and what `pastedInlineParsers` reads. */
  rich(block: NotionBlock, key: string): Node[];
  /** A rich-text property as plain text: a code block's language, an image's source. */
  text(block: NotionBlock, key: string): string;
  /** The block's title, in its block color when it has one. */
  words(block: NotionBlock): Node[];
}

/**
 * The editors whose own clipboard format for blocks `defineClipboard` reads before their HTML, by
 * name: each source's block, and what its parsers write with. So far `notion`, Notion's block JSON.
 * A source is added here, so a parser of one is typed by its own block and the others' stay as they
 * are, and read by a `pasteSourceReaders` entry.
 */
export interface PasteSources {
  notion: { block: NotionBlock; context: NotionBlockContext };
}

/** A source in `PasteSources`. */
export type PasteSource = keyof PasteSources;

/** How one kind of `Source`'s block is pasted: `pastedBlockParsers.of({ source: "notion", type: "equation", toHTML })`. */
export interface PastedBlockParser<Source extends PasteSource> {
  /** The clipboard format it reads. */
  source: Source;
  /** The kind it reads, the source's name for it: Notion's `"to_do"`, `"callout"`. */
  type: string;
  /** For a kind of list item: the list a run of them goes in, whose items `toHTML` gives. */
  list?: ((ctx: PasteSources[Source]["context"]) => HTMLElement) | undefined;
  /** The block as HTML this editor's schema parses; none leaves it out. */
  toHTML(block: PasteSources[Source]["block"], ctx: PasteSources[Source]["context"]): Node[];
}

/** How one kind of inline placeholder in `Source`'s text is pasted: Notion's date (`"d"`), equation (`"e"`). */
export interface PastedInlineParser<Source extends PasteSource> {
  /** The clipboard format it reads. */
  source: Source;
  /** The source's annotation for it. */
  annotation: string;
  /** The node it becomes, from the annotation's argument; null leaves it as text. */
  toHTML(arg: unknown, ctx: PasteSources[Source]["context"]): Node | null;
}

// Each kind of parser and reader by source, so a facet holds any source's, typed by its `source`,
// and `parsersOf` returns one source's by indexing, which stays open to a source merged in later.
type BlockParsers = { [Source in PasteSource]: PastedBlockParser<Source> };
type InlineParsers = { [Source in PasteSource]: PastedInlineParser<Source> };
type Readers = { [Source in PasteSource]: PasteSourceReader<Source> };

/**
 * How blocks copied from another editor are pasted, by source and kind, highest priority first. Each
 * package parses the kinds its nodes stand for; a kind none parses is its words as a paragraph, then
 * the blocks under it.
 */
export const pastedBlockParsers: Facet<BlockParsers[PasteSource]> = defineFacet({ name: "pastedBlockParsers" });

/** How another editor's inline placeholders are pasted; one none parses is written as text: an equation's TeX, a date's day. */
export const pastedInlineParsers: Facet<InlineParsers[PasteSource]> = defineFacet({ name: "pastedInlineParsers" });

/** The parsers of one source, highest priority first, which its reader writes each block through. */
export interface PasteSourceParsers<Source extends PasteSource> {
  blocks: readonly BlockParsers[Source][];
  inlines: readonly InlineParsers[Source][];
}

/**
 * How `defineClipboard` reads one source's own clipboard format, before the HTML beside it:
 * `pasteSourceReaders.of({ source: "wiki", type: "text/x-wiki", toHTML })`.
 */
export interface PasteSourceReader<Source extends PasteSource> {
  /** The source, whose parsers `toHTML` is given. */
  source: Source;
  /** The clipboard type its data is on: Notion's `"text/_notion-blocks-v3-production"`. */
  type: string;
  /**
   * The data as HTML in `doc` that this editor's schema parses, each block through the parsers
   * `parsersOf(state, source)` gives; null when it isn't the source's, which leaves the paste to the
   * next reader.
   */
  toHTML(data: string, doc: Document, state: EditorState): string | null;
}

/** The sources a paste is read from before its HTML, highest priority first; the first whose data is on the clipboard and reads wins. */
export const pasteSourceReaders: Facet<Readers[PasteSource]> = defineFacet({ name: "pasteSourceReaders" });

/** The parsers `state` has for `source`, highest priority first. */
export const parsersOf = <Source extends PasteSource>(state: EditorState, source: Source): PasteSourceParsers<Source> => ({
  blocks: facetValue(state, pastedBlockParsers).filter((parser): parser is BlockParsers[Source] => parser.source === source),
  inlines: facetValue(state, pastedInlineParsers).filter((parser): parser is InlineParsers[Source] => parser.source === source),
});
