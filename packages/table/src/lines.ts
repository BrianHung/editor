import { closeHistory } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import type { Command, EditorState, Transaction } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import {
  addColumn,
  addColumnAfter,
  addColumnBefore,
  addRow,
  addRowAfter,
  addRowBefore,
  CellSelection,
  columnIsHeader,
  deleteCellSelection,
  deleteColumn,
  deleteRow,
  moveTableColumn,
  moveTableRow,
  removeColumn,
  removeRow,
  rowIsHeader,
  selectedRect,
  TableMap,
  toggleHeader,
} from "prosemirror-tables";

/** A row or a column. */
export type TableAxis = "row" | "column";

/** A row or a column of a table, by index. */
export interface TableLine {
  axis: TableAxis;
  index: number;
}

/** What a row's or column's menu does: insert one before or after it, duplicate it, clear its cells, delete it. */
export type TableLineAction = "before" | "after" | "duplicate" | "clear" | "delete";

/** The table at `pos`, or null when there is none (or `pos` is outside the document). */
function tableAt(doc: Node, pos: number) {
  const node = pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;
  return node?.type.spec.tableRole === "table" ? node : null;
}

/** Whether the table's first row (or column) is a header: prosemirror-tables' `table_header` cells. */
export function hasHeader(table: Node, axis: TableAxis): boolean {
  const map = TableMap.get(table);
  return axis === "row" ? rowIsHeader(map, table, 0) : columnIsHeader(map, table, 0);
}

/** Select a whole row or column of the table at `tablePos`. */
export const selectTableLine =
  (tablePos: number, { axis, index }: TableLine): Command =>
  (state, dispatch) => {
    const table = tableAt(state.doc, tablePos);
    if (!table) return false;
    const map = TableMap.get(table);
    const row = axis === "row";
    if (index < 0 || index >= (row ? map.height : map.width)) return false;
    const cell = (r: number, c: number) => state.doc.resolve(tablePos + 1 + map.positionAt(r, c, table));
    const selection = row
      ? CellSelection.rowSelection(cell(index, 0), cell(index, map.width - 1))
      : CellSelection.colSelection(cell(0, index), cell(map.height - 1, index));
    dispatch?.(state.tr.setSelection(selection));
    return true;
  };

/**
 * A copy of a row or column beside it: each cell's content into the one added after it. With merged
 * cells the selected line covers their whole span, so the copy goes after the span, never into a
 * neighbour.
 */
const duplicateLine =
  (tablePos: number, { axis, index }: TableLine): Command =>
  (state, dispatch) => {
    const table = tableAt(state.doc, tablePos);
    if (!table || !(state.selection instanceof CellSelection)) return false;
    const before = TableMap.get(table);
    const rect = { ...selectedRect(state), tableStart: tablePos + 1, table, map: before };
    const row = axis === "row";
    const at = row ? rect.bottom : rect.right;
    const tr = state.tr;
    if (row) addRow(tr, rect, at);
    else addColumn(tr, rect, at);
    const grown = tr.doc.nodeAt(tablePos)!;
    const map = TableMap.get(grown);
    const count = row ? before.width : before.height;
    // Each source once (a merged cell into the first new cell beside it), then filled from the far
    // end back, so each fill leaves the positions still to fill where they were.
    const pairs = new Map<number, number>();
    for (let i = 0; i < count; i++) {
      const from = before.positionAt(row ? index : i, row ? i : index, table);
      const to = row ? map.positionAt(at, i, grown) : map.positionAt(i, at, grown);
      if (![...pairs.values()].includes(to) && !pairs.has(from)) pairs.set(from, to);
    }
    for (const [from, to] of [...pairs].sort((a, b) => b[1] - a[1])) {
      const source = table.nodeAt(from);
      const empty = grown.nodeAt(to);
      const target = tablePos + 1 + to;
      if (source && empty) tr.replaceWith(target + 1, target + empty.nodeSize - 1, source.content);
    }
    dispatch?.(tr);
    return true;
  };

/**
 * Act on a row or column of the table at `tablePos`, as its menu does, with prosemirror-tables' own
 * commands. The action runs with the line selected, and is its own undo step. A header row (or
 * column) stays first: nothing goes in before it. The only row or column can't be deleted.
 */
export const tableLineAction =
  (tablePos: number, line: TableLine, action: TableLineAction): Command =>
  (state, dispatch) => {
    const table = tableAt(state.doc, tablePos);
    if (!table || (action === "before" && line.index === 0 && hasHeader(table, line.axis))) return false;
    // The only row or column: prosemirror-tables' delete says yes until it runs.
    const map = TableMap.get(table);
    if (action === "delete" && (line.axis === "row" ? map.height : map.width) === 1) return false;
    let selected: EditorState | undefined;
    if (!selectTableLine(tablePos, line)(state, (tr) => (selected = state.apply(tr))) || !selected) return false;
    const row = line.axis === "row";
    const commands: Record<TableLineAction, Command> = {
      before: row ? addRowBefore : addColumnBefore,
      after: row ? addRowAfter : addColumnAfter,
      duplicate: duplicateLine(tablePos, line),
      clear: deleteCellSelection,
      delete: row ? deleteRow : deleteColumn,
    };
    // Selecting changed no content, so the action's steps apply to `state`'s document as they are.
    return commands[action](selected, dispatch && ((tr) => dispatch(closeHistory(tr))));
  };

/** Add a row under the table at `tablePos`, or a column at its right. */
export const appendTableLine =
  (tablePos: number, axis: TableAxis): Command =>
  (state, dispatch) => {
    const table = tableAt(state.doc, tablePos);
    if (!table) return false;
    const map = TableMap.get(table);
    return tableLineAction(tablePos, { axis, index: axis === "row" ? map.height - 1 : map.width - 1 }, "after")(state, dispatch);
  };

/**
 * Move a row or column of the table at `tablePos` to `to`, with prosemirror-tables'
 * `moveTableRow` or `moveTableColumn`. A header row (or column) stays first: it doesn't move, and
 * nothing moves before it.
 */
export const moveTableLine =
  (tablePos: number, { axis, index }: TableLine, to: number): Command =>
  (state, dispatch) => {
    const table = tableAt(state.doc, tablePos);
    if (!table || index === to) return false;
    if ((index === 0 || to === 0) && hasHeader(table, axis)) return false;
    const move = axis === "row" ? moveTableRow : moveTableColumn;
    return move({ from: index, to, pos: tablePos + 1 })(state, dispatch);
  };

/** Whether a cell holds nothing: no text, no inline node, at most one empty textblock. */
const emptyCell = (cell: Node) => cell.content.size === 0 || (cell.childCount === 1 && cell.firstChild!.isTextblock && cell.firstChild!.content.size === 0);

/** Whether the table's last row (or column) is empty, and not its only one. */
function emptyLast(table: Node, axis: TableAxis): boolean {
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
function resizeIn(tr: Transaction, tablePos: number, axis: TableAxis, delta: number) {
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
      // transform of its own, then take its steps.
      const column = new Transform(tr.doc);
      addColumn(column as Transaction, rect, map.width);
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
 * Add rows under the table at `tablePos` and columns at its right, or remove empty ones from its
 * end, in one undo step: what dragging its "+" bars does. A line with anything in it is never
 * removed, nor the first. False when nothing would change.
 */
export const resizeTable =
  (tablePos: number, { row = 0, column = 0 }: TableResize): Command =>
  (state, dispatch) => {
    const tr = state.tr;
    resizeIn(tr, tablePos, "row", row);
    resizeIn(tr, tablePos, "column", column);
    if (!tr.docChanged) return false;
    dispatch?.(closeHistory(tr));
    return true;
  };

/**
 * Turn the header row (or column) of the table at `tablePos` on or off, with prosemirror-tables'
 * `toggleHeader`: the first line's cells become `table_header` cells, or `table_cell` again. The
 * selection stays where it was.
 */
export const toggleTableHeader =
  (tablePos: number, axis: TableAxis): Command =>
  (state, dispatch) => {
    let selected: EditorState | undefined;
    if (!selectTableLine(tablePos, { axis, index: 0 })(state, (tr) => (selected = state.apply(tr))) || !selected) return false;
    return toggleHeader(axis)(selected, dispatch && ((tr) => dispatch(tr.setSelection(state.selection.map(tr.doc, tr.mapping)))));
  };
