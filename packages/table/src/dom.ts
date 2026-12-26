import { isDOMElement, scrollerOf } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { TableMap, updateColumnsOnResize } from "prosemirror-tables";
import type { EditorView } from "prosemirror-view";
import type { TableAxis } from "./lines";

/* Measuring the drawn tables: which one is under the pointer, its lines, and where its controls go. */

/** How far outside a table the pointer still counts as on it: room for its grips and "+" bars. */
const REACH = { left: 16, top: 16, right: 28, bottom: 28 };

/** The table under the pointer, and its row and column nearest it, as measured on screen. */
export interface HoveredTable {
  /** The table's position in the document. */
  pos: number;
  rect: DOMRect;
  /** The part of the table its scroll area shows: all of `rect`, unless it's wider than the area and scrolled. */
  visible: DOMRect;
  row: { index: number; count: number; rect: DOMRect };
  column: { index: number; count: number; rect: DOMRect };
}
/**
 * A drawn table's rows, or a row's cells, as they show: with the ones a previewed resize adds (its
 * widgets, which a React editor wraps in an element of their own) and without the ones it hides.
 */
function shown<T extends Element>(parent: Element, selector: string, owner: string): T[] {
  return [...parent.querySelectorAll<T>(selector)].filter((el) => el.closest(owner) === parent && el.getAttribute("data-table-preview") !== "removed");
}
export const rowsOf = (table: HTMLTableElement) => shown<HTMLTableRowElement>(table, "tr", "table");
const cellsOf = (row: HTMLTableRowElement) => shown<HTMLTableCellElement>(row, "td, th", "tr");

/**
 * A drawn table's columns, left to right, each as tall as the table. The cells are laid out on a
 * grid as `TableMap` lays out the table's (a cell spanning rows from above takes its columns in the
 * rows below), so the indexes are the table's columns; each column is measured on the narrowest
 * cell over it, a merged cell's width shared between the columns it spans.
 */
function columnsOf(table: HTMLTableElement): DOMRect[] {
  const { top, height } = table.getBoundingClientRect();
  const columns: { rect: DOMRect; span: number }[] = [];
  // For each column, the first row a cell from above no longer covers.
  const free: number[] = [];
  rowsOf(table).forEach((row, r) => {
    let col = 0;
    for (const cell of cellsOf(row)) {
      while ((free[col] ?? 0) > r) col++;
      const box = cell.getBoundingClientRect();
      const span = Math.max(1, cell.colSpan);
      for (let i = 0; i < span; i++, col++) {
        free[col] = r + Math.max(1, cell.rowSpan);
        const width = box.width / span;
        if ((columns[col]?.span ?? Number.POSITIVE_INFINITY) > span) columns[col] = { rect: new DOMRect(box.left + i * width, top, width, height), span };
      }
    }
  });
  return columns.map((c) => c.rect);
}

/** Whether a point is on a table, or just beside it. */
export function reaches(table: HTMLTableElement, x: number, y: number): boolean {
  const rect = visibleRect(table);
  return x >= rect.left - REACH.left && x <= rect.right + REACH.right && y >= rect.top - REACH.top && y <= rect.bottom + REACH.bottom;
}

/** The table under a point (or just beside it). */
export function tableAtPoint(view: EditorView, x: number, y: number): HTMLTableElement | null {
  for (const table of view.dom.querySelectorAll("table")) if (reaches(table, x, y)) return table;
  return null;
}

// By node name, as `instanceof` can't tell an element of another window (an editor in an iframe).
const isTable = (element: Element): element is HTMLTableElement => element.nodeName === "TABLE";

/** The table drawn for the node at `pos`. */
export function tableElement(view: EditorView, pos: number): HTMLTableElement | null {
  const dom = view.nodeDOM(pos);
  return dom && isDOMElement(dom) ? (isTable(dom) ? dom : dom.querySelector("table")) : null;
}

/**
 * Where a drawn table's node is now, or -1 when it's no longer in the editor. Read when acting
 * rather than kept from when the controls opened: edits above the table (a collaborator's, say)
 * move it in the meantime.
 */
export function tablePos(view: EditorView, table: HTMLTableElement): number {
  const cell = table.rows[0]?.cells[0];
  if (!cell || !view.dom.contains(cell)) return -1;
  const $inside = view.state.doc.resolve(view.posAtDOM(cell, 0));
  for (let d = $inside.depth; d > 0; d--) if ($inside.node(d).type.spec.tableRole === "table") return $inside.before(d);
  return -1;
}

/** The part of a table its scroll area (`[data-node=table]`, the table view's) shows, across. */
function visibleRect(table: HTMLTableElement): DOMRect {
  const rect = table.getBoundingClientRect();
  const area = table.closest("[data-node=table]");
  if (!area) return rect;
  const clip = area.getBoundingClientRect();
  const left = Math.max(rect.left, clip.left);
  const right = Math.max(left, Math.min(rect.right, clip.right));
  return new DOMRect(left, rect.top, right - left, rect.height);
}

/** A table and its row and column nearest a point, wherever the point is. */
export function measureTable(view: EditorView, table: HTMLTableElement, x: number, y: number): HoveredTable | null {
  const rect = table.getBoundingClientRect();
  const visible = visibleRect(table);
  const rows = rowsOf(table);
  const columns = columnsOf(table);
  if (!rows.length || !columns.length) return null;
  // The first line the point is before the end of; past the last, the last.
  const nearest = (rects: DOMRect[], at: number, end: "bottom" | "right") => {
    const i = rects.findIndex((r) => at < r[end]);
    return i === -1 ? rects.length - 1 : i;
  };
  const rowRects = rows.map((r) => r.getBoundingClientRect());
  const row = nearest(rowRects, y, "bottom");
  const column = nearest(columns, x, "right");
  const pos = tablePos(view, table);
  const rowRect = rowRects[row];
  const columnRect = columns[column];
  if (pos < 0 || !rowRect || !columnRect) return null;
  return {
    pos,
    rect,
    visible,
    row: { index: row, count: rows.length, rect: rowRect },
    column: { index: column, count: columns.length, rect: columnRect },
  };
}

const sameRect = (a: DOMRect, b: DOMRect) => a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;

/** Whether two measurements draw the same controls, so a re-measure that changes nothing renders nothing. */
export function same(a: HoveredTable | null, b: HoveredTable | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.pos === b.pos &&
    a.row.index === b.row.index &&
    a.row.count === b.row.count &&
    a.column.index === b.column.index &&
    a.column.count === b.column.count &&
    sameRect(a.rect, b.rect) &&
    sameRect(a.visible, b.visible) &&
    sameRect(a.row.rect, b.row.rect) &&
    sameRect(a.column.rect, b.column.rect)
  );
}

/**
 * Something to position a part against, the shape Base UI's `anchor` and Floating UI's virtual
 * references take: `@editor-components/react`'s `VirtualAnchor`.
 */
export interface TableAnchor {
  getBoundingClientRect: () => DOMRect;
  contextElement: Element | undefined;
}

/** Whether two edges are the same, to within rounding. */
const near = (a: number, b: number) => Math.abs(a - b) < 1;

/**
 * Where a part of the hovered table's controls goes, as a rect on the table's edge, zero across it
 * and as long as the row, column or side it is for (a point for the corner), or `null` for a part
 * scrolled out of view.
 */
export function tableAnchor(
  hovered: HoveredTable,
  part: "grip" | "add" | "corner",
  axis: TableAxis = "row",
  dragging: readonly TableAxis[] | null = null,
): TableAnchor | null {
  const { rect, visible, row, column } = hovered;
  const held = part === "corner" ? dragging?.length === 2 : part === "add" && dragging?.length === 1 && dragging[0] === axis;
  const rightInView = held || near(rect.right, visible.right) || rect.right < visible.right;
  let box: DOMRect;
  if (part === "corner") {
    if (!rightInView) return null;
    box = new DOMRect(rect.right, rect.bottom, 0, 0);
  } else if (part === "grip" && axis === "row") {
    box = new DOMRect(visible.left, row.rect.top, 0, row.rect.height);
  } else if (part === "grip") {
    // The column's grip stays over the part of the column in view, or goes with it.
    const left = Math.max(column.rect.left, visible.left);
    const right = Math.min(column.rect.right, visible.right);
    if (right - left < 1) return null;
    box = new DOMRect(left, rect.top, right - left, 0);
  } else if (axis === "row") {
    box = new DOMRect(visible.left, rect.bottom, visible.width, 0);
  } else {
    if (!rightInView) return null;
    box = new DOMRect(rect.right, rect.top, 0, rect.height);
  }
  return { getBoundingClientRect: () => box, contextElement: undefined };
}

/* What a drag on a table's controls is: a "+" bar adding lines, or a grip moving one. */

/** How far a drag goes per column it adds: its new columns' width. Rows go by the last row's height. */
export const COLUMN_STEP = 120;
/** A row's step when the table isn't laid out. */
export const ROW_STEP = 32;
/** How far the pointer moves on a "+" bar before the press is a drag rather than a click. */
export const DRAG_SLOP = 3;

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
  return { axis, from, to, anchor: { getBoundingClientRect: () => box, contextElement: table } };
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

/* Drawing a table: its columns' widths, and its header row kept in view as it scrolls. */

/**
 * The width a column with none of its own counts for in the table's least width, as
 * prosemirror-tables' resizing counts it while a border is dragged.
 */
export const COLUMN_WIDTH = 100;

/**
 * Write the table's columns onto its `<colgroup>` with prosemirror-tables' `updateColumnsOnResize`,
 * as a resize does while it is dragged: a resized column's width in pixels, any other none, and the
 * table that wide when every column has one, else at least the columns' widths with `COLUMN_WIDTH`
 * for each without, so the columns without share the room left and a drag moves a border by what
 * the pointer moved. `added` columns a previewed resize adds come without a width, and those it
 * removes (negative) go.
 */
export function writeColumns(node: Node, colgroup: HTMLTableColElement, table: HTMLTableElement, added = 0) {
  updateColumnsOnResize(node, colgroup, table, COLUMN_WIDTH);
  const doc = colgroup.ownerDocument;
  for (let i = 0; i < added; i++) colgroup.appendChild(doc.createElement("col"));
  for (let i = 0; i > added && colgroup.lastChild; i--) colgroup.lastChild.remove();
  if (added > 0) {
    // The added columns have no width: the table is at least as wide as them too, and no wider.
    const least = Number.parseFloat(table.style.width || table.style.minWidth) || 0;
    table.style.width = "";
    table.style.minWidth = `${least + added * COLUMN_WIDTH}px`;
  }
}

/**
 * How far down to move a table's header row (`row`) so it stays at the top of its scroll box (`area`'s
 * nearest, else the window) as the table scrolls under it: 0 while the table's top is in view, and
 * never past the table's end. `--editor-table-sticky-top` on `area` keeps it that far lower, under a
 * bar of the page's own.
 */
export function stickyHeaderOffset(area: HTMLElement, table: HTMLTableElement, row: Element): number {
  const box = scrollerOf(area);
  const inset = Number.parseFloat(area.ownerDocument.defaultView?.getComputedStyle(area).getPropertyValue("--editor-table-sticky-top") ?? "") || 0;
  // The box's top, or the window's when the box itself has scrolled partly out of view.
  const top = Math.max(box ? box.getBoundingClientRect().top : 0, 0) + inset;
  const rect = table.getBoundingClientRect();
  const room = rect.height - row.getBoundingClientRect().height;
  return Math.max(0, Math.min(top - rect.top, room));
}

/** Move a table's header row down by `offset` (`--editor-table-header-offset`), saying it is stuck (`data-stuck`) while it is moved. */
export function placeHeader(table: HTMLTableElement, offset: number) {
  const value = offset > 0 ? `${Math.round(offset)}px` : "";
  if (table.style.getPropertyValue("--editor-table-header-offset") === value) return;
  if (value) {
    table.style.setProperty("--editor-table-header-offset", value);
    table.setAttribute("data-stuck", "");
  } else {
    table.style.removeProperty("--editor-table-header-offset");
    table.removeAttribute("data-stuck");
  }
}
