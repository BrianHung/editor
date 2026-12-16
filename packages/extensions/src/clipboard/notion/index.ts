import type { Extension } from "@editor-components/core";
import { type PastedBlock, type PastedBlockContext, pasteSourceReaders } from "@editor-components/extensions/clipboard";
import { notionPasteSource } from "./reader";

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

declare module "@editor-components/extensions/clipboard" {
  interface PasteSources {
    /** Notion's blocks, as JSON beside its HTML. */
    notion: { block: NotionBlock; context: NotionBlockContext };
  }
}

/**
 * Pastes from Notion read its blocks, the JSON it puts beside its HTML, before the HTML: to-dos,
 * toggles, callouts, code in its language, equations, dates and colors come in as this editor's
 * blocks, as far as its schema has them, and as their words where it doesn't. Add it beside
 * `defineClipboard`; a kind is read another way with `pastedBlockParsers.of({ source: "notion", … })`.
 */
export function defineNotionPaste(): Extension<never, never> {
  return pasteSourceReaders.of(notionPasteSource);
}
