import type { TableAxis } from "@editor-components/table";
import { tableResizePreviewOf } from "#internal";
import { isDOMElement } from "@editor-components/core/internal";
import { TableMap } from "prosemirror-tables";
import type { EditorView } from "prosemirror-view";
import type { DOMAttributes, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { columnsOf, rowsOf, type TableAnchor, tablePos, visibleRect } from "./measure";
import type { PointerDrag } from "./use-pointer-drag";

/* What a drag on a table's controls is: a "+" bar adding lines, or a grip moving one. */

/** How far a drag goes per column it adds: its new columns' width. Rows go by the last row's height. */
export const COLUMN_STEP = 120;
/** A row's step when the table isn't laid out. */
export const ROW_STEP = 32;
/** How far the pointer moves on a "+" bar before the press is a drag rather than a click. */
export const DRAG_SLOP = 3;

/** What `getDragProps` gives a part to spread on itself: the pointer handlers a drag needs, in an element's props, so more can join them. */
export interface TableDragProps extends DOMAttributes<Element> {
  onPointerDown: (e: ReactPointerEvent<Element>) => void;
  onPointerMove: (e: ReactPointerEvent<Element>) => void;
  onPointerUp: (e: ReactPointerEvent<Element>) => void;
  onPointerCancel: (e: ReactPointerEvent<Element>) => void;
  onLostPointerCapture: (e: ReactPointerEvent<Element>) => void;
  onClickCapture: (e: ReactMouseEvent<Element>) => void;
}

/** A row or column on its way to a new place. */
export interface TableMove {
  axis: TableAxis;
  /** Its index now. */
  from: number;
  /** Its index once dropped: `from` while the pointer is where it can't go. */
  to: number;
  /** Where it lands, between two lines: a zero-height rect across the table (zero-width down it, for a column). */
  anchor: TableAnchor;
}

export type Lines = Record<TableAxis, number>;

/** A drag on a "+" bar or the corner, from the press to the release. */
export interface Drag extends PointerDrag {
  /** The table's element, to find its node however the document around it changes. */
  table: HTMLTableElement;
  axes: readonly TableAxis[];
  /** How far the pointer goes per line. */
  step: Lines;
}

/** A grip's drag, from the press to the release. */
export interface Move extends PointerDrag {
  table: HTMLTableElement;
  axis: TableAxis;
  /** The index of the line pressed, and the first cell of it, which finds it again after another peer's edit. */
  from: number;
  cell: Element;
  /** The index of the line it goes beside, and the first cell of that. */
  to: number;
  over: Element;
}

/** The first cell of the row or column at `index` in the table at `pos`, as drawn. */
export function lineCell(view: EditorView, pos: number, axis: TableAxis, index: number): Element | null {
  const table = view.state.doc.nodeAt(pos);
  if (!table) return null;
  const map = TableMap.get(table);
  const offset = axis === "row" ? map.map[index * map.width] : map.map[index];
  const dom = offset === undefined ? null : view.nodeDOM(pos + 1 + offset);
  return dom && isDOMElement(dom) ? dom : null;
}

/** The index now of the row or column whose first cell is `cell` in the table at `pos`, or null once it is gone. */
export function lineIndex(view: EditorView, pos: number, axis: TableAxis, cell: Element): number | null {
  const table = view.state.doc.nodeAt(pos);
  if (!table || !cell.isConnected || !view.dom.contains(cell)) return null;
  const at = view.posAtDOM(cell, 0) - 1 - (pos + 1);
  const map = TableMap.get(table);
  if (!map.map.includes(at)) return null;
  const rect = map.findCell(at);
  return axis === "row" ? rect.top : rect.left;
}

/**
 * Where a line moved to the pointer lands: the index of the line under it, and the edge between lines
 * it goes to, the far one of that line when it moves down (or right). `landing`, when given, is the
 * edge the move really goes to (`tableLineLanding`'s `at`, past lines merged with the one under the
 * pointer), and the edge is drawn there.
 */
export function moveTarget(
  table: HTMLTableElement,
  axis: TableAxis,
  from: number,
  x: number,
  y: number,
  landing?: (to: number) => number | null,
): TableMove | null {
  const lines = axis === "row" ? rowsOf(table).map((el) => el.getBoundingClientRect()) : columnsOf(table);
  const end = axis === "row" ? "bottom" : "right";
  const found = lines.findIndex((r) => (axis === "row" ? y : x) < r[end]);
  const to = found === -1 ? lines.length - 1 : found;
  const line = lines[to];
  if (!line) return null;
  // The edge before line `at`, or after the last.
  const at = landing?.(to) ?? (to > from ? to + 1 : to);
  const edge = at < lines.length ? lines[at]?.[axis === "row" ? "top" : "left"] : lines.at(-1)?.[end];
  const visible = visibleRect(table);
  const box = axis === "row" ? new DOMRect(visible.left, edge ?? line.top, visible.width, 0) : new DOMRect(edge ?? line.left, visible.top, 0, visible.height);
  return { axis, from, to, anchor: { getBoundingClientRect: () => box } };
}

/**
 * How many lines a drag of `distance` pixels past where it started adds (negative: removes), when
 * each line is `step` pixels: a line once the pointer is a quarter of one past the start, then one
 * more every `step`.
 */
export function dragLineCount(distance: number, step: number): number {
  if (!(step > 0)) return 0;
  const lines = Math.max(0, Math.ceil((Math.abs(distance) - step / 4) / step));
  return distance < 0 && lines > 0 ? -lines : lines;
}

/** Where a drag's table is now, and how many lines its preview adds (negative: removes). */
export function dragged(view: EditorView, d: Drag): { pos: number; added: Lines } | null {
  const pos = tablePos(view, d.table);
  if (pos < 0) return null;
  const preview = tableResizePreviewOf(view.state);
  return { pos, added: preview?.pos === pos ? { row: preview.row, column: preview.column } : { row: 0, column: 0 } };
}
