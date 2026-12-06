import { Priority, defineKeymap, defineNodes, defineNodeView, definePlugin, union, withPriority } from "@editor-components/core";
import { type Command, Selection, TextSelection, type Transaction } from "prosemirror-state";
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

/** The table the cursor is in, and where it is: in the table's last row, and at the end of its last cell. */
function tableEnd(state: Parameters<Command>[0]) {
  const { $head, empty } = state.selection;
  if (!empty) return null;
  for (let depth = $head.depth; depth > 2; depth--) {
    if ($head.node(depth - 2).type.spec.tableRole !== "table") continue;
    const table = $head.node(depth - 2);
    const lastRow = $head.index(depth - 2) === table.childCount - 1;
    const lastCell = lastRow && $head.index(depth - 1) === $head.node(depth - 1).childCount - 1;
    const atEnd = lastCell && $head.pos === $head.end(depth) && $head.depth === depth;
    return { after: $head.after(depth - 2), lastRow, atEnd };
  }
  return null;
}

/**
 * Leave the table the cursor is in for the block after it, or, when nothing follows it, a new
 * paragraph after it: a way out of a table that ends the page.
 */
export const exitTable = (): Command => (state, dispatch) => {
  const at = tableEnd(state);
  if (!at) return false;
  const $after = state.doc.resolve(at.after);
  const next = $after.nodeAfter ? Selection.findFrom($after, 1) : null;
  if (next) {
    dispatch?.(state.tr.setSelection(next).scrollIntoView());
    return true;
  }
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph || !$after.parent.canReplaceWith($after.index(), $after.index(), paragraph)) return false;
  if (dispatch) {
    const tr = state.tr.insert(at.after, paragraph.create());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, at.after + 1)).scrollIntoView());
  }
  return true;
};

/** ↓ on the last line of the last row, and → at the end of the last cell, leave the table. */
const arrowOut =
  (key: "down" | "right"): Command =>
  (state, dispatch, view) => {
    const at = tableEnd(state);
    if (!at || !(key === "down" ? at.lastRow : at.atEnd)) return false;
    if (key === "down" && view && !view.endOfTextblock("down")) return false;
    return exitTable()(state, dispatch);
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
 * a row. ↓ in the last row and → at the end of the last cell leave the table (`exitTable`), for a
 * paragraph after it when nothing follows. No header cells and no merged cells. The keys and cell selection run at high priority, so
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
        defineKeymap({ Tab: tabAddingRows, "Shift-Tab": goToNextCell(-1), ArrowDown: arrowOut("down"), ArrowRight: arrowOut("right") }),
      ),
      Priority.high,
    ),
  );
}
