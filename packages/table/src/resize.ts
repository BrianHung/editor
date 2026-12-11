import type { Node } from "prosemirror-model";
import { EditorState, type Transaction } from "prosemirror-state";
import { addColumn, addRow, removeColumn, removeRow, TableMap } from "prosemirror-tables";

/** A row or a column. */
export type TableAxis = "row" | "column";

/** The table at `pos`, or null when there is none (or `pos` is outside the document). */
export function tableAt(doc: Node, pos: number) {
  const node = pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;
  return node?.type.spec.tableRole === "table" ? node : null;
}

/** Whether a cell holds nothing: no text, no inline node, at most one empty textblock. */
const emptyCell = (cell: Node) => {
  const only = cell.childCount === 1 ? cell.firstChild : null;
  return cell.content.size === 0 || (!!only && only.isTextblock && only.content.size === 0);
};

/** Whether the table's last row (or column) is empty, and not its only one. */
export function emptyLast(table: Node, axis: TableAxis): boolean {
  const map = TableMap.get(table);
  const line = axis === "row" ? map.height - 1 : map.width - 1;
  if (line < 1) return false;
  const across = axis === "row" ? map.width : map.height;
  for (let i = 0; i < across; i++) {
    const cell = table.nodeAt(axis === "row" ? map.positionAt(line, i, table) : map.positionAt(i, line, table));
    if (!cell || !emptyCell(cell)) return false;
  }
  return true;
}

/** Add `delta` lines at the table's end, or remove up to `-delta` empty ones from it. */
export function resizeIn(tr: Transaction, tablePos: number, axis: TableAxis, delta: number) {
  let done = 0;
  while (done !== delta) {
    const table = tableAt(tr.doc, tablePos);
    if (!table) break;
    const map = TableMap.get(table);
    const rect = { table, map, tableStart: tablePos + 1, left: 0, top: 0, right: map.width, bottom: map.height };
    if (delta > 0 && axis === "row") addRow(tr, rect, map.height);
    else if (delta > 0) {
      // prosemirror-tables' addColumn maps its positions through all of the transaction's steps, not
      // only its own, so a second column in one transaction lands out of place: add each in a
      // transaction of its own, then take its steps.
      const column = EditorState.create({ doc: tr.doc }).tr;
      addColumn(column, rect, map.width);
      for (const step of column.steps) tr.step(step);
    } else if (emptyLast(table, axis)) {
      if (axis === "row") removeRow(tr, rect, map.height - 1);
      else removeColumn(tr, rect, map.width - 1);
    } else break;
    done += delta > 0 ? 1 : -1;
  }
}

/** How many rows and columns to add at a table's end (negative: empty ones to remove). */
export interface TableResize {
  row?: number;
  column?: number;
}

/**
 * How many lines `resize` would really add or remove at the end of the table at `tablePos`: no more
 * empty ones than there are, and never the first. Null when there is no table there.
 */
export function resizedBy(doc: Node, tablePos: number, { row = 0, column = 0 }: TableResize): { row: number; column: number } | null {
  const table = tableAt(doc, tablePos);
  if (!table) return null;
  // prosemirror-tables' line helpers take a Transaction, so this resizes in a state of its own.
  const tr = EditorState.create({ doc }).tr;
  resizeIn(tr, tablePos, "row", row);
  resizeIn(tr, tablePos, "column", column);
  const before = TableMap.get(table);
  const resized = tr.doc.nodeAt(tablePos);
  if (!resized) return null;
  const after = TableMap.get(resized);
  return { row: after.height - before.height, column: after.width - before.width };
}
