import { closeHistory } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import type { Command, EditorState, Transaction } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import {
  addColumn,
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRow,
  addRowBefore,
  CellSelection,
  deleteCellSelection,
  deleteColumn,
  deleteRow,
  removeColumn,
  removeRow,
  selectedRect,
  TableMap,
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
function tableAt(state: EditorState, pos: number) {
  const node = pos >= 0 && pos < state.doc.content.size ? state.doc.nodeAt(pos) : null;
  return node?.type.spec.tableRole === "table" ? node : null;
}

/** The cell at `row`, `column` of the table at `tablePos`, resolved inside it. */
function cellAt(state: EditorState, tablePos: number, row: number, column: number) {
  const table = tableAt(state, tablePos);
  if (!table) return null;
  const map = TableMap.get(table);
  if (row < 0 || row >= map.height || column < 0 || column >= map.width) return null;
  return state.doc.resolve(tablePos + 1 + map.positionAt(row, column, table));
}

/** Select a whole row or column of the table at `tablePos`. */
export const selectTableLine =
  (tablePos: number, { axis, index }: TableLine): Command =>
  (state, dispatch) => {
    const table = tableAt(state, tablePos);
    if (!table) return false;
    const map = TableMap.get(table);
    const row = axis === "row";
    const $first = row ? cellAt(state, tablePos, index, 0) : cellAt(state, tablePos, 0, index);
    const $last = row ? cellAt(state, tablePos, index, map.width - 1) : cellAt(state, tablePos, map.height - 1, index);
    if (!$first || !$last) return false;
    dispatch?.(state.tr.setSelection(row ? CellSelection.rowSelection($first, $last) : CellSelection.colSelection($first, $last)));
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
    const table = tableAt(state, tablePos);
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
 * Act on a row or column of the table at `tablePos`, as its menu does. The action runs with the line
 * selected, and is its own undo step, which takes it back whole.
 */
export const tableLineAction =
  (tablePos: number, line: TableLine, action: TableLineAction): Command =>
  (state, dispatch) => {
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
    const table = tableAt(state, tablePos);
    if (!table) return false;
    const map = TableMap.get(table);
    return tableLineAction(tablePos, { axis, index: axis === "row" ? map.height - 1 : map.width - 1 }, "after")(state, dispatch);
  };

/** Whether a cell holds nothing: no text, no inline node, at most one empty textblock. */
const emptyCell = (cell: Node) => cell.content.size === 0 || (cell.childCount === 1 && cell.firstChild!.isTextblock && cell.firstChild!.content.size === 0);

/**
 * How many of the table's last rows (or columns) are empty, counting in from the end and stopping at
 * the first that isn't. The first line never counts: a table keeps at least one.
 */
export function emptyTrailingLines(table: Node, axis: TableAxis): number {
  const map = TableMap.get(table);
  const lines = axis === "row" ? map.height : map.width;
  const across = axis === "row" ? map.width : map.height;
  let count = 0;
  for (let line = lines - 1; line > 0; line--) {
    for (let i = 0; i < across; i++) {
      const cell = table.nodeAt(axis === "row" ? map.positionAt(line, i, table) : map.positionAt(i, line, table));
      if (!cell || !emptyCell(cell)) return count;
    }
    count++;
  }
  return count;
}

/**
 * Grow the table at `tablePos` by `delta` rows at the bottom (or columns at the right), or with a
 * negative `delta` shrink it by as many of its trailing lines as are empty, up to `-delta`. A line
 * with anything in it is never removed, nor the first. Steps onto `tr`; returns how many lines it
 * added (negative: removed).
 */
export function resizeTableIn(tr: Transaction, tablePos: number, axis: TableAxis, delta: number): number {
  const at = () => {
    const table = tr.doc.nodeAt(tablePos);
    if (table?.type.spec.tableRole !== "table") return null;
    const map = TableMap.get(table);
    return { table, map, tableStart: tablePos + 1, left: 0, top: 0, right: map.width, bottom: map.height };
  };
  const first = at();
  if (!first || delta === 0) return 0;
  const steps = delta > 0 ? delta : Math.min(-delta, emptyTrailingLines(first.table, axis));
  for (let i = 0; i < steps; i++) {
    const rect = at()!;
    if (delta > 0 && axis === "row") addRow(tr, rect, rect.map.height);
    else if (delta > 0) {
      // prosemirror-tables' addColumn maps its positions through all of the transaction's steps, not
      // only its own, so a second column in one transaction lands out of place: add each in a
      // transform of its own, then take its steps.
      const column = new Transform(tr.doc);
      addColumn(column as Transaction, rect, rect.map.width);
      for (const step of column.steps) tr.step(step);
    } else axis === "row" ? removeRow(tr, rect, rect.map.height - 1) : removeColumn(tr, rect, rect.map.width - 1);
  }
  return delta > 0 ? steps : -steps;
}

/**
 * Add `delta` rows under the table at `tablePos` (or columns at its right), or remove up to `-delta`
 * of its trailing empty ones: what dragging its "+" bar does, as one undo step. False when there is
 * nothing to change.
 */
export const resizeTable =
  (tablePos: number, axis: TableAxis, delta: number): Command =>
  (state, dispatch) => {
    const tr = state.tr;
    if (resizeTableIn(tr, tablePos, axis, delta) === 0) return false;
    dispatch?.(closeHistory(tr));
    return true;
  };

/**
 * How many lines a drag of `distance` pixels past where it started adds (negative: removes), when
 * each line is `step` pixels: a line once the pointer is a quarter of one past the
 * start, then one more every `step`.
 */
export function dragLineCount(distance: number, step: number): number {
  if (!(step > 0)) return 0;
  const lines = Math.max(0, Math.ceil((Math.abs(distance) - step / 4) / step));
  return distance < 0 && lines > 0 ? -lines : lines;
}
