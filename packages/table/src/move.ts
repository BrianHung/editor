import { history } from "@editor-components/extensions/history";
import type { Node } from "prosemirror-model";

import type { Command } from "@editor-components/core";
import { TableMap } from "prosemirror-tables";
import { hasTableHeader, lineSelection, type TableLine } from "./lines";
import { type TableAxis, tableNodeAt } from "./resize";

/** Whether a merged cell crosses the boundary before line `at`: it spans the line before and the line after. */
function crossed(map: TableMap, axis: TableAxis, at: number): boolean {
  const row = axis === "row";
  if (at <= 0 || at >= (row ? map.height : map.width)) return false;
  for (let i = 0; i < (row ? map.width : map.height); i++) {
    const after = row ? at * map.width + i : i * map.width + at;
    if (map.map[after] === map.map[after - (row ? map.width : 1)]) return true;
  }
  return false;
}

/** The lines around `index`, `start` to `end`, that no merged cell crosses into or out of: what moves with it. */
function block(map: TableMap, axis: TableAxis, index: number): { start: number; end: number } {
  let start = index;
  let end = index + 1;
  for (;;) {
    if (crossed(map, axis, start)) start--;
    else if (crossed(map, axis, end)) end++;
    else return { start, end };
  }
}

/**
 * Where moving line `index` of `table` to `to` lands, as `moveTableLine` moves it: the lines that
 * move (`moving`, merged cells' lines with it) and the edge between lines they go before (`at`).
 * Null when it doesn't move: `to` is among the moving lines, out of the table, or before a header.
 */
export function tableLineLanding(table: Node, axis: TableAxis, index: number, to: number): { moving: { start: number; end: number }; at: number } | null {
  const map = TableMap.get(table);
  const count = axis === "row" ? map.height : map.width;
  if (index < 0 || index >= count || to < 0 || to >= count) return null;
  const moving = block(map, axis, index);
  if (to >= moving.start && to < moving.end) return null;
  const target = block(map, axis, to);
  const at = to > index ? target.end : target.start;
  if ((moving.start === 0 || at === 0) && hasTableHeader(table, axis)) return null;
  return { moving, at };
}

/** A stretch of the document, `from` to `to`, to go before `target`. */
interface Move {
  from: number;
  to: number;
  target: number;
}

/**
 * What moving lines `start` to `end` of `table` (at `tableStart`) to before line `at` moves: the
 * rows, or in each row its cells in those columns, to before its first cell from `at` on. A cell
 * spanning rows is in its first row only, and the rows under it move around where it is.
 */
function lineMoves(table: Node, tableStart: number, axis: TableAxis, { start, end }: { start: number; end: number }, at: number): Move[] {
  const moves: Move[] = [];
  if (axis === "row") {
    const rows: number[] = [];
    table.forEach((_row, offset) => {
      rows.push(tableStart + offset);
    });
    rows.push(tableStart + table.content.size);
    const from = rows[start];
    const to = rows[end];
    const target = rows[at];
    if (from !== undefined && to !== undefined && target !== undefined) moves.push({ from, to, target });
    return moves;
  }
  const map = TableMap.get(table);
  table.forEach((row, rowOffset) => {
    const rowStart = tableStart + rowOffset + 1;
    const move = { from: -1, to: -1, target: rowStart + row.content.size };
    row.forEach((cell, offset) => {
      const column = map.colCount(rowOffset + 1 + offset);
      if (column >= start && column < end) {
        if (move.from < 0) move.from = rowStart + offset;
        move.to = rowStart + offset + cell.nodeSize;
      }
      if (column >= at) move.target = Math.min(move.target, rowStart + offset);
    });
    if (move.from >= 0) moves.push(move);
  });
  return moves;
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
    const landing = table && tableLineLanding(table, axis, index, to);
    if (!table || !landing) return false;
    const { moving, at } = landing;
    if (dispatch) {
      const tr = state.tr;
      for (const move of lineMoves(table, tablePos + 1, axis, moving, at)) {
        const from = tr.mapping.map(move.from);
        const end = tr.mapping.map(move.to);
        const content = tr.doc.slice(from, end).content;
        tr.delete(from, end).insert(tr.mapping.map(move.target), content);
      }
      const moved = (at > moving.start ? at - (moving.end - moving.start) : at) + index - moving.start;
      const selection = lineSelection(tr.doc, tablePos, { axis, index: moved });
      if (selection) tr.setSelection(selection);
      // Its own undo step, as the line's other actions are, not part of the typing before it.
      dispatch(history.isolate(tr, "before"));
    }
    return true;
  };
