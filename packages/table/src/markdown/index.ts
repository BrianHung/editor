import { defineMarkdown, inlineMarkdown, type MarkdownSerializerState } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";
import { TableMap } from "prosemirror-tables";

/**
 * Row `row` of `table` as one line: `| a | b |`, each cell's text where it starts, and the places a
 * merged cell covers across and down left empty, as prosemirror-tables' `TableMap` lays them out.
 */
function writeRow(state: MarkdownSerializerState, table: Node, map: TableMap, row: number) {
  const { width } = map;
  for (let column = 0; column < width; column++) {
    state.write(column ? " | " : "| ");
    const i = row * width + column;
    const pos = map.map[i];
    // A cell starts at a slot whose left and upper neighbours hold other cells, as prosemirror-tables'
    // `cellsInRect` tells. A hole in a table whose rows are short is 0, where no cell starts.
    const starts = pos && !(column && map.map[i - 1] === pos) && !(row && map.map[i - width] === pos);
    const cell = starts ? table.nodeAt(pos) : null;
    if (cell) writeCell(state, cell);
  }
  state.write(" |");
}

/**
 * A cell's content, with every `|` in its Markdown escaped: in text, code, a link's address, an
 * equation, a mention's or an image's attributes. GFM takes one backslash off each `\|` in a row
 * before it reads the cell's inlines, so each comes back as it was.
 */
function writeCell(state: MarkdownSerializerState, cell: Node) {
  const written = inlineMarkdown(state, cell, "|");
  if (written === null) state.renderInline(cell);
  else state.write(written.replace(/\|/g, "\\|"));
}

/**
 * Tables as GitHub's tables, the first row as the header. A line break in a cell is `<br>`, and
 * every `|` in a cell's Markdown is escaped (`writeCell`). What GitHub's tables can't hold is lost:
 * merged cells (written as the first cell and empty ones), column widths, a header column, a table
 * whose first row isn't a header (it becomes one), and columns' alignment.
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
