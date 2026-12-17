import { container, markdownRules, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";
import { columnWidthOf } from "./schema";

export const columnsMarkdown = markdownRules.of({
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
