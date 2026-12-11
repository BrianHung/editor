import { defineMarkdown, leafContainer, tokenAttrs, writeContainer } from "@editor-components/markdown";

/** A table of contents is drawn from the headings, so it is an empty container in their place: `:::toc` and `:::`, with its color. */
export const defineTableOfContentsMarkdown = () =>
  defineMarkdown({
    nodes: { table_of_contents: (state, node, _parent, _index, serializer) => writeContainer(state, serializer, node, "toc", { color: node.attrs.color }) },
    tokens: { container_toc: { node: "table_of_contents", getAttrs: (token) => ({ color: tokenAttrs(token).color ?? null }) } },
    plugins: [leafContainer("toc", { caption: false })],
  });
