import { defineFacet, type Facet } from "@editor-components/core";

/**
 * Another editor's clipboard format for blocks, beyond HTML: `"notion"`, Notion's block JSON. A
 * format's blocks come as `PastedBlock`s, read as untrusted: what isn't as it writes them is left out.
 */
export type PasteSource = "notion";

/** A block from another editor's clipboard (`PasteSource`). */
export interface PastedBlock {
  id: string;
  /** The source's name for its kind: Notion's `"to_do"`, `"equation"`. */
  type: string;
  properties?: Record<string, unknown> | undefined;
  format?: Record<string, unknown> | undefined;
  /** The ids of the blocks under it. */
  content?: string[] | undefined;
}

/** What a reader writes its HTML with, in the document being pasted into. */
export interface PastedBlockContext {
  /** A new element with these attributes and children. */
  el(tag: string, attrs?: Record<string, string>, ...children: (Node | string)[]): HTMLElement;
  /** A rich-text property (`"title"`, `"caption"`) as inline nodes: marks, links, colors and what `pastedInlineParsers` reads. */
  rich(block: PastedBlock, key: string): Node[];
  /** A rich-text property as plain text: a code block's language, an image's source. */
  text(block: PastedBlock, key: string): string;
  /** The block's title, in its block color when it has one. */
  words(block: PastedBlock): Node[];
  /** The blocks under it, each written once. */
  children(block: PastedBlock): Node[];
}

/** How one kind of another editor's block is pasted: `pastedBlockParsers.of({ source: "notion", type: "equation", toHTML })`. */
export interface PastedBlockParser {
  /** The clipboard format it reads. */
  source: PasteSource;
  /** The kind it reads, the source's name for it: Notion's `"to_do"`, `"callout"`. */
  type: string;
  /** For a kind of list item: the list a run of them goes in, whose items `toHTML` gives. */
  list?: ((ctx: PastedBlockContext) => HTMLElement) | undefined;
  /** The block as HTML this editor's schema parses; none leaves it out. */
  toHTML(block: PastedBlock, ctx: PastedBlockContext): Node[];
}

/** How one kind of inline placeholder in another editor's text is pasted: Notion's date (`"d"`), equation (`"e"`). */
export interface PastedInlineParser {
  /** The clipboard format it reads. */
  source: PasteSource;
  /** The source's annotation for it. */
  annotation: string;
  /** The node it becomes, from the annotation's argument; null leaves it as text. */
  toHTML(arg: unknown, ctx: PastedBlockContext): Node | null;
}

/**
 * How blocks copied from another editor are pasted, by source and kind, highest priority first. Each
 * package parses the kinds its nodes stand for; a kind none parses is its words as a paragraph, then
 * the blocks under it.
 */
export const pastedBlockParsers: Facet<PastedBlockParser> = defineFacet<PastedBlockParser>({ name: "pastedBlockParsers" });

/** How another editor's inline placeholders are pasted; one none parses is written as text: an equation's TeX, a date's day. */
export const pastedInlineParsers: Facet<PastedInlineParser> = defineFacet<PastedInlineParser>({ name: "pastedInlineParsers" });
