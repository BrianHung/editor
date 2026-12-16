import { defineFacet, type Facet } from "@editor-components/core";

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
 * A source is added here, so a parser of one is typed by its own block and the others' stay as they are.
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

/** A parser of any one source, typed by its `source`. */
type AnyOf<Parser extends Record<PasteSource, unknown>> = Parser[PasteSource];

/**
 * How blocks copied from another editor are pasted, by source and kind, highest priority first. Each
 * package parses the kinds its nodes stand for; a kind none parses is its words as a paragraph, then
 * the blocks under it.
 */
export const pastedBlockParsers: Facet<AnyOf<{ [Source in PasteSource]: PastedBlockParser<Source> }>> = defineFacet({ name: "pastedBlockParsers" });

/** How another editor's inline placeholders are pasted; one none parses is written as text: an equation's TeX, a date's day. */
export const pastedInlineParsers: Facet<AnyOf<{ [Source in PasteSource]: PastedInlineParser<Source> }>> = defineFacet({ name: "pastedInlineParsers" });

/** The parsers in `parsers` of `source`. */
export const parsersOf = <Source extends PasteSource, Parser extends { source: PasteSource }>(parsers: readonly Parser[], source: Source) =>
  parsers.filter((parser): parser is Extract<Parser, { source: Source }> => parser.source === source);
