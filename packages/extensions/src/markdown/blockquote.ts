import { defineMarkdown } from "@editor-components/markdown";
import { defaultNodeWriter } from "./defaults";

/** Quotes as `> `. */
export const defineBlockquoteMarkdown = () =>
  defineMarkdown({ nodes: { blockquote: defaultNodeWriter("blockquote") }, tokens: { blockquote: { block: "blockquote" } } });
