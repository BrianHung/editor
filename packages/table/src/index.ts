import { Priority, defineKeymap, defineNodes, defineNodeView, definePlugin, union, withPriority } from "@editor-components/core";
import { type Command, TextSelection, type Transaction } from "prosemirror-state";
import {
  addColumnAfter,
  addRowAfter,
  columnResizing,
  deleteColumn,
  deleteRow,
  deleteTable as pmDeleteTable,
  goToNextCell,
  isInTable,
  tableEditing,
  tableNodes,
} from "prosemirror-tables";
import { TableView } from "./view";

const nodes = tableNodes({ tableGroup: "block", cellContent: "inline*", cellAttributes: {} });

/**
 * Insert a table (3×3 by default) in place of an empty top-level textblock, or after the block the
 * selection ends in, with the cursor in its first cell.
 */
export const insertTable =
  ({ rows = 3, columns = 3 }: { rows?: number; columns?: number } = {}): Command =>
  (state, dispatch) => {
    const { table, table_row, table_cell } = state.schema.nodes;
    if (!table || !table_row || !table_cell || rows < 1 || columns < 1) return false;
    const $to = state.selection.$to;
    // The top-level block the selection ends in; at the document's own level (a selected block), the
    // table goes after the selection.
    const block = $to.depth > 0 ? $to.node(1) : null;
    const empty = block?.isTextblock === true && block.content.size === 0;
    const from = empty ? $to.before(1) : block ? $to.after(1) : state.selection.to;
    const to = empty ? $to.after(1) : from;
    const $at = state.doc.resolve(from);
    if (!$at.parent.canReplaceWith($at.index(), $at.index() + (empty ? 1 : 0), table)) return false;
    if (!dispatch) return true;
    const made = table.create(
      null,
      Array.from({ length: rows }, () =>
        table_row.create(
          null,
          Array.from({ length: columns }, () => table_cell.create()),
        ),
      ),
    );
    const tr = state.tr.replaceWith(from, to, made);
    // The cursor goes in the first cell, ready to type: table, row and cell each open one position.
    dispatch(tr.setSelection(TextSelection.create(tr.doc, from + 3)).scrollIntoView());
    return true;
  };

/** Tab in a table's last cell adds a row and moves into it, in one step. */
const tabAddingRows: Command = (state, dispatch) => {
  if (goToNextCell(1)(state, dispatch)) return true;
  if (!isInTable(state)) return false;
  let added: Transaction | undefined;
  if (!addRowAfter(state, (tr) => (added = tr)) || !added) return false;
  if (!dispatch) return true;
  // The new row's first cell is the next cell from where the cursor was, in the grown table.
  // Moving between cells only sets the selection, so it carries over onto the added row's step.
  const tr = added;
  goToNextCell(1)(state.apply(tr), (move) => tr.setSelection(move.selection));
  dispatch(tr.scrollIntoView());
  return true;
};

export {
  appendTableLine,
  dragLineCount,
  emptyTrailingLines,
  resizeTable,
  resizeTableIn,
  selectTableLine,
  type TableAxis,
  type TableLine,
  type TableLineAction,
  tableLineAction,
} from "./lines";

/** Add a row after the selected cell's row. */
export const addTableRowAfter = () => addRowAfter;
/** Add a column after the selected cell's column. */
export const addTableColumnAfter = () => addColumnAfter;
/** Delete the selected rows. */
export const deleteTableRow = () => deleteRow;
/** Delete the selected columns. */
export const deleteTableColumn = () => deleteColumn;
/** Delete the table the selection is in. */
export const deleteTable = () => pmDeleteTable;

export { TableView, writeColumns } from "./view";

/** Options for `defineTable`. */
export interface TableOptions {
  /** Columns can be resized by dragging the border at their right. Default true. */
  resizable?: boolean;
  /** The narrowest a dragged column gets, in pixels. Default 32. */
  minColumnWidth?: number;
}

/**
 * Tables whose cells hold text: Tab and Shift+Tab move between cells, and Tab in the last cell adds
 * a row. No header cells and no merged cells. The keys and cell selection run at high priority, so
 * Tab in a cell moves between cells before a list or code block's Tab sees it, wherever the table
 * comes in the union.
 *
 * Each table is drawn in a scroll area, `<div data-table>`, its columns `--editor-table-column-width`
 * wide until one is dragged wider or narrower by its right border (kept in its cells' `colwidth`).
 * A table wider than its area scrolls sideways; on a page, the stylesheet's `--editor-table-breakout-*`
 * tokens let the area reach past the text column.
 */
export function defineTable({ resizable = true, minColumnWidth = 32 }: TableOptions = {}) {
  return union(
    defineNodes({ table: { ...nodes.table } }),
    // A cell is a textblock, so a gap cursor would take the line between two cells for a place to
    // start one: rows allow none.
    defineNodes({ table_row: { ...nodes.table_row, content: "table_cell+", allowGapCursor: false } }),
    defineNodes({ table_cell: { ...nodes.table_cell } }),
    // Resizing draws the table with its view, and comes before cell selection so a press on a border
    // resizes; without it, the same view still draws the table.
    resizable ? union() : defineNodeView("table", (node) => new TableView(node)),
    withPriority(
      union(
        resizable ? definePlugin(columnResizing({ View: TableView, cellMinWidth: minColumnWidth })) : union(),
        definePlugin(tableEditing()),
        defineKeymap({ Tab: tabAddingRows, "Shift-Tab": goToNextCell(-1) }),
      ),
      Priority.high,
    ),
  );
}
