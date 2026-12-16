import { defineFacet, type Facet } from "@editor-components/core";

/** A block from Notion's clipboard JSON, read as untrusted: what isn't as Notion writes it is left out. */
export interface NotionBlock {
  id: string;
  /** Notion's name for its kind: `"to_do"`, `"equation"`. */
  type: string;
  properties?: Record<string, unknown> | undefined;
  format?: Record<string, unknown> | undefined;
  /** The ids of the blocks under it. */
  content?: string[] | undefined;
}

/** What a reader writes its HTML with, in the document being pasted into. */
export interface NotionContext {
  /** A new element with these attributes and children. */
  el(tag: string, attrs?: Record<string, string>, ...children: (Node | string)[]): HTMLElement;
  /** A rich-text property (`"title"`, `"caption"`) as inline nodes: marks, links, colors and what `notionInlines` reads. */
  rich(block: NotionBlock, key: string): Node[];
  /** A rich-text property as plain text: a code block's language, an image's source. */
  text(block: NotionBlock, key: string): string;
  /** The block's title, in its block color when it has one. */
  words(block: NotionBlock): Node[];
  /** The blocks under it, each written once. */
  children(block: NotionBlock): Node[];
}

/** How one kind of Notion block is pasted: `notionBlocks.of({ type: "equation", toHTML })`. */
export interface NotionBlockReader {
  /** The kind it reads, Notion's name for it: `"to_do"`, `"callout"`. */
  type: string;
  /** For a kind of list item: the list a run of them goes in, whose items `toHTML` gives. */
  list?: ((ctx: NotionContext) => HTMLElement) | undefined;
  /** The block as HTML this editor's schema parses; none leaves it out. */
  toHTML(block: NotionBlock, ctx: NotionContext): Node[];
}

/** How one kind of inline placeholder is pasted: a date (`"d"`), an equation (`"e"`). */
export interface NotionInlineReader {
  /** Notion's annotation for it. */
  annotation: string;
  /** The node it becomes, from the annotation's argument; null leaves it as text. */
  toHTML(arg: unknown, ctx: NotionContext): Node | null;
}

/**
 * How Notion's blocks are pasted, by kind, highest priority first. Each package reads the kinds its
 * nodes stand for; a kind none reads is its words as a paragraph, then the blocks under it.
 */
export const notionBlocks: Facet<NotionBlockReader> = defineFacet<NotionBlockReader>({ name: "notionBlocks" });

/** How Notion's inline placeholders are pasted; one none reads is written as text: an equation's TeX, a date's day. */
export const notionInlines: Facet<NotionInlineReader> = defineFacet<NotionInlineReader>({ name: "notionInlines" });
