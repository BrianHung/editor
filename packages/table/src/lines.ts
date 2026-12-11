import { addEffects } from "@editor-components/core";
import { closeHistory } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";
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
  rowIsHeader,
  selectedRect,
  TableMap,
  toggleHeader,
} from "prosemirror-tables";
import { previewKey, setPreview } from "./preview";
import { emptyLast, resizeIn, type TableAxis, type TableResize, tableAt } from "./resize";

export type { TableAxis, TableResize };

/** A row or a column of a table, by index. */
export interface TableLine {
  axis: TableAxis;
  index: number;
}

/** What a row's or column's menu does: insert one before or after it, duplicate it, clear its cells, delete it. */
export type TableLineAction = "before" | "after" | "duplicate" | "clear" | "delete";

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
    const grown = tr.doc.nodeAt(tablePos);
    if (!grown) return false;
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
export const actOnTableLine =
  (tablePos: number, line: TableLine, action: TableLineAction): Command =>
  (state, dispatch) => {
    const table = tableAt(state.doc, tablePos);
    if (!table || (action === "before" && line.index === 0 && hasHeader(table, line.axis))) return false;
    // The only row or column: prosemirror-tables' delete says yes until it runs.
    const map = TableMap.get(table);
    if (action === "delete" && (line.axis === "row" ? map.height : map.width) === 1) return false;
    // With the line selected, each of prosemirror-tables' commands applies: asked, that is the answer.
    if (!selectTableLine(tablePos, line)(state)) return false;
    if (!dispatch) return true;
    let selected: EditorState | undefined;
    selectTableLine(tablePos, line)(state, (tr) => (selected = state.apply(tr)));
    if (!selected) return false;
    const row = line.axis === "row";
    const commands: Record<TableLineAction, Command> = {
      before: row ? addRowBefore : addColumnBefore,
      after: row ? addRowAfter : addColumnAfter,
      duplicate: duplicateLine(tablePos, line),
      clear: deleteCellSelection,
      delete: row ? deleteRow : deleteColumn,
    };
    // Selecting changed no content, so the action's steps apply to `state`'s document as they are.
    return commands[action](selected, (tr) => dispatch(closeHistory(tr)));
  };

/** Add a row under the table at `tablePos`, or a column at its right. */
export const appendTableLine =
  (tablePos: number, axis: TableAxis): Command =>
  (state, dispatch) => {
    const table = tableAt(state.doc, tablePos);
    if (!table) return false;
    const map = TableMap.get(table);
    return actOnTableLine(tablePos, { axis, index: axis === "row" ? map.height - 1 : map.width - 1 }, "after")(state, dispatch);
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
    // Its own undo step, as the line's other actions are, not part of the typing before it.
    return move({ from: index, to, pos: tablePos + 1 })(state, dispatch && ((tr) => dispatch(closeHistory(tr))));
  };

/**
 * Add rows under the table at `tablePos` and columns at its right, or remove empty ones from its
 * end, in one undo step: what dragging its "+" bars does. A line with anything in it is never
 * removed, nor the first. False when nothing would change.
 */
export const resizeTable =
  (tablePos: number, { row = 0, column = 0 }: TableResize): Command =>
  (state, dispatch) => {
    const table = tableAt(state.doc, tablePos);
    if (!table) return false;
    // Something is added, or there is an empty line at the end to take away.
    const changes = (axis: TableAxis, delta: number) => delta > 0 || (delta < 0 && emptyLast(table, axis));
    if (!changes("row", row) && !changes("column", column)) return false;
    if (!dispatch) return true;
    const tr = state.tr;
    resizeIn(tr, tablePos, "row", row);
    resizeIn(tr, tablePos, "column", column);
    // Made, it is no longer previewed.
    if (previewKey.getState(state)) addEffects(tr, setPreview.of(null));
    dispatch(closeHistory(tr));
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
    // With the first line selected, `toggleHeader` applies: asked, that is the answer.
    if (!selectTableLine(tablePos, { axis, index: 0 })(state)) return false;
    if (!dispatch) return true;
    let selected: EditorState | undefined;
    selectTableLine(tablePos, { axis, index: 0 })(state, (tr) => (selected = state.apply(tr)));
    return !!selected && toggleHeader(axis)(selected, (tr) => dispatch(tr.setSelection(state.selection.map(tr.doc, tr.mapping))));
  };
