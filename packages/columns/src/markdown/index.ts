import { container, defineMarkdown, tokenAttrs, writeContainer } from "@editor-components/markdown";

/**
 * Columns have no Markdown, so a row is a container of containers, its fence longer than theirs:
 * `::::columns`, then `:::column{width="0.5"}`, its blocks and `:::` for each column, then `::::`.
 * A renderer without containers shows the columns' blocks one after another.
 */
export const defineColumnsMarkdown = () =>
  defineMarkdown({
    nodes: {
      column_list: (state, node, _parent, _index, serializer) => writeContainer(state, serializer, node, "columns", {}, (inner) => inner.renderContent(node)),
      column: (state, node, _parent, _index, serializer) =>
        writeContainer(state, serializer, node, "column", { width: node.attrs.width }, (inner) => inner.renderContent(node)),
    },
    tokens: {
      container_columns: { block: "column_list" },
      container_column: {
        block: "column",
        getAttrs: (token) => {
          const width = Number(tokenAttrs(token).width);
          return { width: width > 0 && width <= 1 ? width : null };
        },
      },
    },
    plugins: [container("columns"), container("column")],
  });
