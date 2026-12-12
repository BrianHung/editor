import { addEffects } from "@editor-components/core";
import { closeHistory } from "prosemirror-history";
import { type Node, Slice } from "prosemirror-model";
import type { Command, Transaction } from "prosemirror-state";
import {
  addColumn,
  addRow,
  CellSelection,
  columnIsHeader,
  removeColumn,
  removeRow,
  rowIsHeader,
  type TableRect,
  TableMap,
  tableNodeTypes,
} from "prosemirror-tables";
import { previewKey, setPreview } from "./preview";
import { resizedBy, resizeTransaction, type TableAxis, type TableResize, tableNodeAt, tableRect } from "./resize";

export type { TableAxis, TableResize };

/** A row or a column of a table, by index. */
export interface TableLine {
  axis: TableAxis;
  index: number;
}

/** What a row's or column's menu does: insert one before or after it, duplicate it, clear its cells, delete it. */
export type TableLineAction = "before" | "after" | "duplicate" | "clear" | "delete";

/** Whether `table`'s first row (or column) is a header: prosemirror-tables' `table_header` cells, as its `rowIsHeader` reads them. @internal For the package's own entry points. */
export function hasTableHeader(table: Node, axis: TableAxis): boolean {
  const map = TableMap.get(table);
  return axis === "row" ? rowIsHeader(map, table, 0) : columnIsHeader(map, table, 0);
}

/** The selection of a whole row or column of the table at `tablePos`, or null when there is no such line. */
function lineSelection(doc: Node, tablePos: number, { axis, index }: TableLine): CellSelection | null {
  const table = tableNodeAt(doc, tablePos);
  if (!table) return null;
  const map = TableMap.get(table);
  const row = axis === "row";
  if (index < 0 || index >= (row ? map.height : map.width)) return null;
  // The cells covering its first and last slots, as prosemirror-tables' `colSelection` finds its
  // ends: `positionAt` skips a slot a rowspan covers from above.
  const first = row ? map.map[index * map.width] : map.map[index];
  const last = row ? map.map[(index + 1) * map.width - 1] : map.map[(map.height - 1) * map.width + index];
  if (first === undefined || last === undefined) return null;
  const $first = doc.resolve(tablePos + 1 + first);
  const $last = doc.resolve(tablePos + 1 + last);
  return row ? CellSelection.rowSelection($first, $last) : CellSelection.colSelection($first, $last);
}

/** Select a whole row or column of the table at `tablePos`. */
export const selectTableLine =
  (tablePos: number, line: TableLine): Command =>
  (state, dispatch) => {
    const selection = lineSelection(state.doc, tablePos, line);
    if (!selection) return false;
    dispatch?.(state.tr.setSelection(selection));
    return true;
  };

/** The rectangle a line's selection covers: with merged cells, their whole span. */
function lineRect(selection: CellSelection, tablePos: number): TableRect | null {
  const found = tableRect(selection.$anchorCell.doc, tablePos);
  if (!found) return null;
  const { map, tableStart } = found;
  return { ...found, ...map.rectBetween(selection.$anchorCell.pos - tableStart, selection.$headCell.pos - tableStart) };
}

/**
 * A copy of the line in `rect` beside it: each cell's content into the one added after it. With merged
 * cells the line covers their whole span, so the copy goes after the span, never into a neighbour.
 */
function duplicateLine(tr: Transaction, rect: TableRect, { axis, index }: TableLine) {
  const { table, map: before, tableStart } = rect;
  const row = axis === "row";
  const at = row ? rect.bottom : rect.right;
  if (row) addRow(tr, rect, at);
  else addColumn(tr, rect, at);
  const grown = tr.doc.nodeAt(tableStart - 1);
  if (!grown) return;
  const map = TableMap.get(grown);
  const count = row ? before.width : before.height;
  // The cell at slot `i` of line `line`, by its position, or undefined where a cell from an earlier
  // line spans it (a merged cell above, or to the left): the line's own cells, in the map's slots,
  // as prosemirror-tables' `cellsInRect` tells them apart.
  const ownCell = ({ map: slots, width }: TableMap, line: number, i: number) => {
    const slot = row ? line * width + i : i * width + line;
    const spanned = line > 0 && slots[slot - (row ? width : 1)] === slots[slot];
    return spanned ? undefined : slots[slot];
  };
  // Each source once (a merged cell into the first new cell beside it), then filled from the far
  // end back, so each fill leaves the positions still to fill where they were.
  const pairs = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const from = ownCell(before, index, i);
    const to = ownCell(map, at, i);
    if (from !== undefined && to !== undefined && ![...pairs.values()].includes(to) && !pairs.has(from)) pairs.set(from, to);
  }
  for (const [from, to] of [...pairs].sort((a, b) => b[1] - a[1])) {
    const source = table.nodeAt(from);
    const empty = grown.nodeAt(to);
    const target = tableStart + to;
    if (source && empty) tr.replaceWith(target + 1, target + empty.nodeSize - 1, source.content);
  }
}

/** Empty every cell in `rect`, leaving each as a new cell of its kind is. */
function clearLine(tr: Transaction, { table, map, tableStart, ...rect }: TableRect) {
  for (const pos of map.cellsInRect(rect)) {
    const cell = table.nodeAt(pos);
    const empty = cell?.type.createAndFill()?.content;
    if (!cell || !empty || cell.content.eq(empty)) continue;
    const from = tableStart + pos;
    tr.replace(tr.mapping.map(from + 1), tr.mapping.map(from + cell.nodeSize - 1), new Slice(empty, 0, 0));
  }
}

/** Remove every row (or column) `rect` covers, from the last back, as prosemirror-tables' `deleteRow` does. */
function removeLine(tr: Transaction, rect: TableRect, axis: TableAxis) {
  const row = axis === "row";
  const current = { ...rect };
  for (let i = (row ? rect.bottom : rect.right) - 1; ; i--) {
    if (row) removeRow(tr, current, i);
    else removeColumn(tr, current, i);
    const table = tr.doc.nodeAt(rect.tableStart - 1);
    if (i === (row ? rect.top : rect.left) || !table) break;
    current.table = table;
    current.map = TableMap.get(table);
  }
}

/**
 * Act on a row or column of the table at `tablePos`, as its menu does, with prosemirror-tables' line
 * helpers on one transaction: the line is selected, and the action is its own undo step. A header
 * row (or column) stays first: nothing goes in before it. The only row or column can't be deleted.
 */
export const actOnTableLine =
  (tablePos: number, line: TableLine, action: TableLineAction): Command =>
  (state, dispatch) => {
    const selection = lineSelection(state.doc, tablePos, line);
    const rect = selection && lineRect(selection, tablePos);
    if (!selection || !rect || (action === "before" && line.index === 0 && hasTableHeader(rect.table, line.axis))) return false;
    const row = line.axis === "row";
    const whole = row ? rect.top === 0 && rect.bottom === rect.map.height : rect.left === 0 && rect.right === rect.map.width;
    if (action === "delete" && whole) return false;
    if (!dispatch) return true;
    const tr = state.tr.setSelection(selection);
    if (action === "before" || action === "after") {
      const at = action === "before" ? (row ? rect.top : rect.left) : row ? rect.bottom : rect.right;
      if (row) addRow(tr, rect, at);
      else addColumn(tr, rect, at);
    } else if (action === "duplicate") duplicateLine(tr, rect, line);
    else if (action === "clear") clearLine(tr, rect);
    else removeLine(tr, rect, line.axis);
    dispatch(closeHistory(tr));
    return true;
  };

/** Add a row under the table at `tablePos`, or a column at its right. */
export const appendTableLine =
  (tablePos: number, axis: TableAxis): Command =>
  (state, dispatch) => {
    const table = tableNodeAt(state.doc, tablePos);
    if (!table) return false;
    const map = TableMap.get(table);
    return actOnTableLine(tablePos, { axis, index: axis === "row" ? map.height - 1 : map.width - 1 }, "after")(state, dispatch);
  };

/** Whether a merged cell crosses the boundary before line `at`: it spans the line before and the line after. */
function crossed(map: TableMap, axis: TableAxis, at: number): boolean {
  const row = axis === "row";
  if (at <= 0 || at >= (row ? map.height : map.width)) return false;
  for (let i = 0, across = row ? map.width : map.height; i < across; i++) {
    const [before, after] = row ? [(at - 1) * map.width + i, at * map.width + i] : [i * map.width + at - 1, i * map.width + at];
    if (map.map[before] === map.map[after]) return true;
  }
  return false;
}

/** The lines around `index`, `start` to `end`, that no merged cell crosses into or out of: what moves with it. */
function block(map: TableMap, axis: TableAxis, index: number) {
  let [start, end] = [index, index + 1];
  while (crossed(map, axis, start) || crossed(map, axis, end)) {
    if (crossed(map, axis, start)) start--;
    else end++;
  }
  return { start, end };
}

/**
 * Move the rows `start` to `end` of the table at `tableStart` to before row `at`: delete them and
 * insert them there, so another peer's edit in any other row maps through.
 */
function moveRows(tr: Transaction, table: Node, tableStart: number, { start, end }: { start: number; end: number }, at: number) {
  const pos: number[] = [];
  table.forEach((_row, offset) => void pos.push(tableStart + offset));
  pos.push(tableStart + table.content.size);
  const [from, to, target] = [pos[start]!, pos[end]!, pos[at]!];
  const rows = tr.doc.slice(from, to).content;
  tr.delete(from, to).insert(tr.mapping.map(target), rows);
}

/**
 * Move the columns `start` to `end` of the table at `tableStart` to before column `at`: in each row,
 * its cells in them deleted and inserted before its first cell from `at` on. A cell spanning rows is
 * in its first row only, and the rows under it move around where it is.
 */
function moveColumns(tr: Transaction, table: Node, tableStart: number, map: TableMap, { start, end }: { start: number; end: number }, at: number) {
  const moves: { from: number; to: number; target: number }[] = [];
  table.forEach((row, rowOffset) => {
    const rowStart = tableStart + rowOffset + 1;
    let [from, to, target] = [-1, -1, rowStart + row.content.size];
    row.forEach((cell, offset) => {
      const column = map.colCount(rowOffset + 1 + offset);
      const pos = rowStart + offset;
      if (column >= start && column < end) {
        if (from < 0) from = pos;
        to = pos + cell.nodeSize;
      }
      if (column >= at && target === rowStart + row.content.size) target = pos;
    });
    if (from >= 0) moves.push({ from, to, target });
  });
  for (const move of moves) {
    const [from, to] = [tr.mapping.map(move.from), tr.mapping.map(move.to)];
    const cells = tr.doc.slice(from, to).content;
    tr.delete(from, to).insert(tr.mapping.map(move.target), cells);
  }
}

/**
 * Move a row or column of the table at `tablePos` so it is at `to`: after the line there when it
 * moves down (or right), before it when it moves up (or left). Merged cells move whole: a line a
 * merged cell spans moves with the lines it spans, and goes past the lines `to` is merged with. A
 * header row (or column) stays first: it doesn't move, and nothing moves before it.
 *
 * The lines are deleted and inserted again, steps that map, as prosemirror-tables' own `addRow` and
 * `removeRow` are, so another peer typing in the table keeps the typing anywhere but in the moved
 * lines. (prosemirror-tables' `moveTableRow` replaces the whole table, and throws with merged cells.)
 * The moved line is selected, and the move is its own undo step.
 */
export const moveTableLine =
  (tablePos: number, { axis, index }: TableLine, to: number): Command =>
  (state, dispatch) => {
    const table = tableNodeAt(state.doc, tablePos);
    if (!table) return false;
    const map = TableMap.get(table);
    const count = axis === "row" ? map.height : map.width;
    if (index < 0 || index >= count || to < 0 || to >= count) return false;
    const moving = block(map, axis, index);
    const target = block(map, axis, to);
    if (to >= moving.start && to < moving.end) return false;
    const at = to > index ? target.end : target.start;
    if ((moving.start === 0 || at === 0) && hasTableHeader(table, axis)) return false;
    if (dispatch) {
      const tr = state.tr;
      if (axis === "row") moveRows(tr, table, tablePos + 1, moving, at);
      else moveColumns(tr, table, tablePos + 1, map, moving, at);
      const moved = (at > moving.start ? at - (moving.end - moving.start) : at) + index - moving.start;
      const selection = lineSelection(tr.doc, tablePos, { axis, index: moved });
      if (selection) tr.setSelection(selection);
      // Its own undo step, as the line's other actions are, not part of the typing before it.
      dispatch(closeHistory(tr));
    }
    return true;
  };

/**
 * Add rows under the table at `tablePos` and columns at its right, or remove empty ones from its
 * end, in one undo step: what dragging its "+" bars does. A line with anything in it is never
 * removed, nor the first. False when nothing would change.
 */
export const resizeTable =
  (tablePos: number, resize: TableResize): Command =>
  (state, dispatch) => {
    const by = resizedBy(state.doc, tablePos, resize);
    if (!by || (!by.row && !by.column)) return false;
    if (dispatch) {
      const tr = resizeTransaction(state, tablePos, by);
      // Made, it is no longer previewed.
      if (previewKey.getState(state)) addEffects(tr, setPreview.of(null));
      dispatch(closeHistory(tr));
    }
    return true;
  };

/**
 * Turn the header row (or column) of the table at `tablePos` on or off: the first line's cells
 * become prosemirror-tables' `table_header` cells, or `table_cell` again. The corner, in both lines,
 * stays a header while the other line is one.
 */
export const toggleTableHeader =
  (tablePos: number, axis: TableAxis): Command =>
  (state, dispatch) => {
    const table = tableNodeAt(state.doc, tablePos);
    if (!table) return false;
    if (dispatch) {
      const map = TableMap.get(table);
      const types = tableNodeTypes(state.schema);
      const type = hasTableHeader(table, axis) ? types.cell : types.header_cell;
      const corner = hasTableHeader(table, axis === "row" ? "column" : "row") ? 1 : 0;
      const line = axis === "row" ? { left: corner, top: 0, right: map.width, bottom: 1 } : { left: 0, top: corner, right: 1, bottom: map.height };
      const tr = state.tr;
      for (const pos of map.cellsInRect(line)) {
        const cell = table.nodeAt(pos);
        if (cell) tr.setNodeMarkup(tablePos + 1 + pos, type, cell.attrs);
      }
      dispatch(tr);
    }
    return true;
  };
