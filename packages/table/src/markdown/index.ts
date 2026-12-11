import { defineMarkdown, type MarkdownSerializer, type MarkdownSerializerState, renderToString } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";

/** A cell's text on one line: line breaks as `<br>`, and pipes escaped. */
function cellText(state: MarkdownSerializerState, serializer: MarkdownSerializer, cell: Node): string {
  return renderToString(state, serializer, cell, (inner) => inner.renderInline(cell))
    .trim()
    .replace(/\|/g, "\\|")
    .replace(/\\\n/g, "<br>")
    .replace(/\n/g, " ");
}

/**
 * Tables as GitHub's tables, the first row as the header. A line break in a cell is `<br>`. What GitHub's tables can't hold is lost: merged cells (written as the first cell and empty
 * ones), column widths, a header column, a table whose first row isn't a header (it becomes one),
 * and columns' alignment.
 */
export const defineTableMarkdown = () =>
  defineMarkdown({
    nodes: {
      table: (state, node, _parent, _index, serializer) => {
        const rows: string[][] = [];
        node.forEach((row) => {
          const cells: string[] = [];
          row.forEach((cell) => {
            cells.push(cellText(state, serializer, cell));
            for (let i = 1; i < (cell.attrs.colspan ?? 1); i++) cells.push("");
          });
          rows.push(cells);
        });
        const width = Math.max(1, ...rows.map((r) => r.length));
        const line = (cells: readonly string[]) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? "").join(" | ")} |`;
        rows.forEach((cells, i) => {
          if (i) state.ensureNewLine();
          state.write(line(cells));
          if (i === 0) {
            state.ensureNewLine();
            state.write(line(Array(width).fill("---")));
          }
        });
        state.closeBlock(node);
      },
    },
    tokens: {
      table: { block: "table" },
      thead: { ignore: true },
      tbody: { ignore: true },
      tr: { block: "table_row" },
      th: { block: "table_header" },
      td: { block: "table_cell" },
    },
  });
