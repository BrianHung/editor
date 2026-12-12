import { defineMarkdown, type MarkdownSerializerState } from "@editor-components/markdown";
import { Fragment, type Node } from "prosemirror-model";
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
    if (cell) state.renderInline(withPipesEscaped(cell));
  }
  state.write(" |");
}

/** A `|` escaped for a cell. */
const escapePipes = (text: string) => text.replace(/\|/g, "\\|");

/**
 * `node` with a `|` escaped where Markdown writes text as it is: in code, in an inline node (an
 * equation), and in a mark's attributes (a link's address). Text's own `|` the rule's `escape`
 * escapes. GFM takes a backslash off every `\|` in a cell before it reads its inlines, so these
 * come back as they were.
 */
function withPipesEscaped(node: Node, raw = false): Node {
  if (node.isText) {
    const { text = "" } = node;
    const marks = node.marks.map((mark) => {
      const attrs = Object.fromEntries(Object.entries(mark.attrs).map(([name, value]) => [name, typeof value === "string" ? escapePipes(value) : value]));
      return mark.type.create(attrs);
    });
    const code = raw || node.marks.some((mark) => mark.type.spec.code);
    return node.type.schema.text(code ? escapePipes(text) : text, marks);
  }
  const content: Node[] = [];
  node.forEach((child) => {
    content.push(withPipesEscaped(child, raw || node.isInline));
  });
  return node.copy(Fragment.from(content));
}

/**
 * Tables as GitHub's tables, the first row as the header. A line break in a cell is `<br>`, and a
 * `|` is escaped, in code and links too. What GitHub's tables can't hold is lost: merged cells (written as the first cell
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
