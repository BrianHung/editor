import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";

/** Quotes as `> `. */
export const defineBlockquoteMarkdown = () =>
  defineMarkdown({ nodes: { blockquote: defaultMarkdownSerializer.nodes.blockquote! }, tokens: { blockquote: { block: "blockquote" } } });
