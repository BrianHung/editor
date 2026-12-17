import { container, markdownRules, tokenAttrs, writeContainer } from "@editor-components/markdown";
import { columnWidthOf } from "#internal";

/**
 * Columns have no Markdown, so a row is a container of containers, its fence longer than theirs:
 * `::::columns`, then `:::column{width="0.5"}`, its blocks and `:::` for each column, then `::::`.
 * A renderer without containers shows the columns' blocks one after another.
 */
export const defineColumnsMarkdown = () =>
  markdownRules.of({
    containers: { column_list: true, column: true },
    nodes: {
      column_list: (state, node) => writeContainer(state, node, "columns", {}, (inner) => inner.renderContent(node)),
      column: (state, node) => writeContainer(state, node, "column", { width: columnWidthOf(node) }, (inner) => inner.renderContent(node)),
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
