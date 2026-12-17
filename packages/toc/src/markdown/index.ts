import { markdownRules, leafContainer, tokenAttrs, writeContainer } from "@editor-components/markdown";
import { tableOfContentsAttrsOf } from "@editor-components/toc";

/** A table of contents is drawn from the headings, so it is an empty container in their place: `:::toc` and `:::`, with its color. */
export const defineTableOfContentsMarkdown = () =>
  markdownRules.of({
    containers: { table_of_contents: true },
    nodes: { table_of_contents: (state, node) => writeContainer(state, node, "toc", tableOfContentsAttrsOf(node)) },
    tokens: { container_toc: { node: "table_of_contents", getAttrs: (token) => ({ color: tokenAttrs(token).color ?? null }) } },
    plugins: [leafContainer("toc", { caption: false })],
  });
