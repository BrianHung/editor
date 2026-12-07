import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";

/** Headings as `#` to `######`. Setext headings (underlined with `===`) read as headings too. */
export const defineHeadingMarkdown = () =>
  defineMarkdown({
    nodes: { heading: defaultMarkdownSerializer.nodes.heading! },
    tokens: { heading: { block: "heading", getAttrs: (token) => ({ level: Number(token.tag.slice(1)) }) } },
  });
