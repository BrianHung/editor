import { defineMarkdown, type MarkdownSerializerState } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";

/** A row as one line: `| a | b |`, each cell's text in place, a merged cell's place left empty. */
function writeRow(state: MarkdownSerializerState, row: Node, width: number) {
  let column = 0;
  const cell = () => state.write(column++ ? " | " : "| ");
  row.forEach((node) => {
    cell();
    state.renderInline(node);
    for (let i = 1; i < (node.attrs.colspan ?? 1); i++) cell();
  });
  while (column < width) cell();
  state.write(" |");
}

/**
 * Tables as GitHub's tables, the first row as the header. A line break in a cell is `<br>`, and a
 * `|` is escaped. What GitHub's tables can't hold is lost: merged cells (written as the first cell
 * and empty ones), column widths, a header column, a table whose first row isn't a header (it
 * becomes one), and columns' alignment.
 */
export const defineTableMarkdown = () =>
  defineMarkdown({
    nodes: {
      table: (state, node) => {
        let width = 1;
        node.forEach((row) => {
          let cells = 0;
          row.forEach((cell) => void (cells += cell.attrs.colspan ?? 1));
          width = Math.max(width, cells);
        });
        node.forEach((row, _, i) => {
          if (i) state.ensureNewLine();
          writeRow(state, row, width);
          if (i === 0) {
            state.ensureNewLine();
            state.write(`|${" --- |".repeat(width)}`);
          }
        });
        state.closeBlock(node);
      },
    },
    escape: /\|/g,
    tokens: {
      table: { block: "table" },
      thead: { ignore: true },
      tbody: { ignore: true },
      tr: { block: "table_row" },
      th: { block: "table_header" },
      td: { block: "table_cell" },
    },
  });
