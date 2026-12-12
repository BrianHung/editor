import { defineMarkdown, type MarkdownSerializerState } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";
import { TableMap } from "prosemirror-tables";

/**
 * Row `row` of `table` as one line: `| a | b |`, each cell's text where it starts, and the places a
 * merged cell covers across and down left empty, as prosemirror-tables' `TableMap` lays them out.
 */
function writeRow(state: MarkdownSerializerState, table: Node, map: TableMap, row: number) {
  for (let column = 0; column < map.width; column++) {
    state.write(column ? " | " : "| ");
    const pos = map.map[row * map.width + column];
    // A hole in a table whose rows are short is 0, where no cell starts.
    const cell = pos ? table.nodeAt(pos) : null;
    if (!cell || !pos) continue;
    const { left, top } = map.findCell(pos);
    if (left === column && top === row) state.renderInline(cell);
  }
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
        const map = TableMap.get(node);
        for (let row = 0; row < map.height; row++) {
          if (row) state.ensureNewLine();
          writeRow(state, node, map, row);
          if (row === 0) {
            state.ensureNewLine();
            state.write(`|${" --- |".repeat(map.width)}`);
          }
        }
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
