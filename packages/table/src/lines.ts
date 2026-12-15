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

/** Whether `table`'s first row (or column) is a header: prosemirror-tables' `table_header` cells, as its `rowIsHeader` reads them. Not API: the `/react` entry reaches it as `#internal`. */
export function hasTableHeader(table: Node, axis: TableAxis): boolean {
  const map = TableMap.get(table);
  return axis === "row" ? rowIsHeader(map, table, 0) : columnIsHeader(map, table, 0);
}

/** The selection of a whole row or column of the table at `tablePos`, or null when there is no such line. */
export function lineSelection(doc: Node, tablePos: number, { axis, index }: TableLine): CellSelection | null {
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

/**
 * The rectangle a line covers: with merged cells anywhere in it, their whole span, which can take in
 * more merged cells, so it grows until none sticks out.
 */
function lineRect(doc: Node, tablePos: number, { axis, index }: TableLine): TableRect | null {
  const found = tableRect(doc, tablePos);
  if (!found) return null;
  const { map } = found;
  let rect = axis === "row" ? { left: 0, right: map.width, top: index, bottom: index + 1 } : { left: index, right: index + 1, top: 0, bottom: map.height };
  for (let grown = true; grown; ) {
    grown = false;
    for (let row = rect.top; row < rect.bottom; row++)
      for (let col = rect.left; col < rect.right; col++) {
        const cell = map.findCell(map.map[row * map.width + col] ?? 0);
        const next = {
          left: Math.min(rect.left, cell.left),
          right: Math.max(rect.right, cell.right),
          top: Math.min(rect.top, cell.top),
          bottom: Math.max(rect.bottom, cell.bottom),
        };
        if (next.left < rect.left || next.right > rect.right || next.top < rect.top || next.bottom > rect.bottom) [rect, grown] = [next, true];
      }
  }
  return { ...found, ...rect };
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
  const filled = new Set<number>();
  for (let i = 0; i < count; i++) {
    const from = ownCell(before, index, i);
    const to = ownCell(map, at, i);
    if (from === undefined || to === undefined || filled.has(to) || pairs.has(from)) continue;
    pairs.set(from, to);
    filled.add(to);
  }
  for (const [from, to] of [...pairs].sort((a, b) => b[1] - a[1])) {
    const source = table.nodeAt(from);
    const empty = grown.nodeAt(to);
    const target = tableStart + to;
    if (source && empty) tr.replaceWith(target + 1, target + empty.nodeSize - 1, source.content);
  }
}

/**
 * Empty the cells of one line, merged ones reaching into it included, leaving each as a new cell of
 * its kind is. Not the line's rect, which, grown over merged cells, reaches cells of other lines.
 */
function clearLine(tr: Transaction, { table, map, tableStart }: TableRect, { axis, index }: TableLine) {
  const cells = new Set(map.map.filter((_, slot) => (axis === "row" ? Math.floor(slot / map.width) : slot % map.width) === index));
  for (const pos of cells) {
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
 * Not API: the commands below are, and the `/react` entry reaches it as `#internal` for its menu.
 */
export const actOnTableLine =
  (tablePos: number, line: TableLine, action: TableLineAction): Command =>
  (state, dispatch) => {
    const selection = lineSelection(state.doc, tablePos, line);
    const rect = selection && lineRect(state.doc, tablePos, line);
    if (!selection || !rect) return false;
    const row = line.axis === "row";
    const at = action === "before" ? (row ? rect.top : rect.left) : row ? rect.bottom : rect.right;
    if (action === "before" && at === 0 && hasTableHeader(rect.table, line.axis)) return false;
    const whole = row ? rect.top === 0 && rect.bottom === rect.map.height : rect.left === 0 && rect.right === rect.map.width;
    if (action === "delete" && whole) return false;
    if (!dispatch) return true;
    const tr = state.tr.setSelection(selection);
    if (action === "before" || action === "after") {
      if (row) addRow(tr, rect, at);
      else addColumn(tr, rect, at);
    } else if (action === "duplicate") duplicateLine(tr, rect, line);
    else if (action === "clear") clearLine(tr, rect, line);
    else removeLine(tr, rect, line.axis);
    dispatch(closeHistory(tr));
    return true;
  };

/**
 * Insert an empty row (or column) before or after a line of the table at `tablePos`, as one undo
 * step, with the new line selected. A header row (or column) stays first: nothing goes in before it.
 */
export const insertTableLine = (tablePos: number, line: TableLine, side: "before" | "after"): Command => actOnTableLine(tablePos, line, side);

/** Copy a row (or column) of the table at `tablePos` in after itself, as one undo step. */
export const duplicateTableLine = (tablePos: number, line: TableLine): Command => actOnTableLine(tablePos, line, "duplicate");

/** Empty the cells of a row (or column) of the table at `tablePos`, as one undo step. */
export const clearTableLine = (tablePos: number, line: TableLine): Command => actOnTableLine(tablePos, line, "clear");

/** Delete a row (or column) of the table at `tablePos`, as one undo step. The only row or column can't be deleted. */
export const deleteTableLine = (tablePos: number, line: TableLine): Command => actOnTableLine(tablePos, line, "delete");

/** Add a row under the table at `tablePos`, or a column at its right. */
export const appendTableLine =
  (tablePos: number, axis: TableAxis): Command =>
  (state, dispatch) => {
    const table = tableNodeAt(state.doc, tablePos);
    if (!table) return false;
    const map = TableMap.get(table);
    return actOnTableLine(tablePos, { axis, index: axis === "row" ? map.height - 1 : map.width - 1 }, "after")(state, dispatch);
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
