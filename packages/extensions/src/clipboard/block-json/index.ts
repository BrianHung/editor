import type { PastedBlock, PastedBlockContext } from "@editor-components/extensions/clipboard";

export { blockJSON } from "./reader";

/** A block of the block-JSON clipboard format, read as untrusted: what isn't as the format writes it is left out. */
export interface JSONBlock extends PastedBlock {
  properties?: Record<string, unknown> | undefined;
  format?: Record<string, unknown> | undefined;
  /** The ids of the blocks under it. */
  content?: string[] | undefined;
}

/** What a parser of JSON blocks writes with: rich-text properties too. */
export interface JSONBlockContext extends PastedBlockContext<JSONBlock> {
  /** A rich-text property (`"title"`, `"caption"`) as inline nodes: marks, links, colors and what `clipboard.inlineParsers` reads. */
  rich(block: JSONBlock, key: string): Node[];
  /** A rich-text property as plain text: a code block's language, an image's source. */
  text(block: JSONBlock, key: string): string;
  /** The block's title, in its block color when it has one. */
  words(block: JSONBlock): Node[];
}

declare module "@editor-components/extensions/clipboard" {
  interface PasteSources {
    /** Blocks as JSON beside the HTML, keyed by id, each with its `properties`, `format` and `content`. */
    blockJSON: { block: JSONBlock; context: JSONBlockContext };
  }
}
