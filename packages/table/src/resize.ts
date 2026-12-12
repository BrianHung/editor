import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { addColumn, addRow, removeColumn, removeRow, type TableRect, TableMap } from "prosemirror-tables";

/** A row or a column. */
export type TableAxis = "row" | "column";

/** The table at `pos`, or null when there is none (or `pos` is outside the document). */
export function tableNodeAt(doc: Node, pos: number) {
  const node = pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;
  return node?.type.spec.tableRole === "table" ? node : null;
}

/** The whole table at `tablePos` as prosemirror-tables' `TableRect`, or null when there is none. */
export function tableRect(doc: Node, tablePos: number): TableRect | null {
  const table = tableNodeAt(doc, tablePos);
  if (!table) return null;
  const map = TableMap.get(table);
  return { table, map, tableStart: tablePos + 1, left: 0, top: 0, right: map.width, bottom: map.height };
}

/** Whether a cell holds nothing: no text, no inline node, at most one empty textblock. */
const emptyCell = (cell: Node) => {
  const only = cell.childCount === 1 ? cell.firstChild : null;
  return cell.content.size === 0 || (!!only && only.isTextblock && only.content.size === 0);
};

/** Whether every cell of a row (or column) of the table is empty. */
function emptyLine(table: Node, map: TableMap, axis: TableAxis, line: number): boolean {
  const across = axis === "row" ? map.width : map.height;
  for (let i = 0; i < across; i++) {
    const cell = table.nodeAt(axis === "row" ? map.positionAt(line, i, table) : map.positionAt(i, line, table));
    if (!cell || !emptyCell(cell)) return false;
  }
  return true;
}

/** How many of the table's last rows (or columns) are empty, never counting its first. */
function emptyAtEnd(table: Node, axis: TableAxis): number {
  const map = TableMap.get(table);
  let line = (axis === "row" ? map.height : map.width) - 1;
  while (line >= 1 && emptyLine(table, map, axis, line)) line--;
  return (axis === "row" ? map.height : map.width) - 1 - line;
}

/** How many rows and columns to add at a table's end (negative: empty ones to remove). */
export interface TableResize {
  row?: number;
  column?: number;
}

/**
 * How many lines `resizeTable` would really add or remove at the end of the table at `tablePos`: no
 * more empty ones than there are, and never the first. Null when there is no table there.
 */
export function resizedBy(doc: Node, tablePos: number, { row = 0, column = 0 }: TableResize): { row: number; column: number } | null {
  const table = tableNodeAt(doc, tablePos);
  if (!table) return null;
  const lines = (axis: TableAxis, delta: number) => (delta >= 0 ? delta : Math.max(delta, 0 - emptyAtEnd(table, axis)));
  return { row: lines("row", row), column: lines("column", column) };
}

/**
 * A transaction of `state`'s that adds lines at the end of the table at `tablePos`, or removes them,
 * by as many as `resizedBy` says. Columns go in first, against the table as the transaction found
 * it: prosemirror-tables' `addColumn` maps its positions through all of a transaction's steps, so
 * each lands after the one before. Reported upstream: pending (DESIGN.md).
 */
export function resizeTransaction(state: EditorState, tablePos: number, by: { row: number; column: number }): Transaction {
  const tr = state.tr;
  const found = tableRect(tr.doc, tablePos);
  if (!found) return tr;
  for (let i = 0; i < by.column; i++) addColumn(tr, found, found.map.width);
  for (let i = 0; i > by.column; i--) {
    const rect = tableRect(tr.doc, tablePos);
    if (rect) removeColumn(tr, rect, rect.map.width - 1);
  }
  for (let i = 0; i < by.row; i++) {
    const rect = tableRect(tr.doc, tablePos);
    if (rect) addRow(tr, rect, rect.map.height);
  }
  for (let i = 0; i > by.row; i--) {
    const rect = tableRect(tr.doc, tablePos);
    if (rect) removeRow(tr, rect, rect.map.height - 1);
  }
  return tr;
}
