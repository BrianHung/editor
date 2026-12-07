import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";

/** Paragraphs as Markdown. An empty paragraph has no Markdown, so it is left out. */
export const defineParagraphMarkdown = () =>
  defineMarkdown({
    nodes: { paragraph: defaultMarkdownSerializer.nodes.paragraph!, text: defaultMarkdownSerializer.nodes.text! },
    tokens: { paragraph: { block: "paragraph" } },
  });
