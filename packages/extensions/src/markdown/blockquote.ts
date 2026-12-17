import { markdownRules } from "@editor-components/markdown";
import { defaultNodeWriter } from "./defaults";

/** Quotes as `> `. */
export const defineBlockquoteMarkdown = () =>
  markdownRules.of({ nodes: { blockquote: defaultNodeWriter("blockquote") }, tokens: { blockquote: { block: "blockquote" } } });
