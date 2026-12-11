import type { TableAxis } from "@editor-components/table";
import type { VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";

/* Measuring the drawn tables: which one is under the pointer, its lines, and where its controls go. */

/** How far outside a table the pointer still counts as on it: room for its grips and "+" bars. */
export const REACH = { left: 16, top: 16, right: 28, bottom: 28 };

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
export function shown<T extends Element>(parent: Element, selector: string, owner: string): T[] {
  return [...parent.querySelectorAll<T>(selector)].filter((el) => el.closest(owner) === parent && el.getAttribute("data-table-preview") !== "removed");
}
export const rowsOf = (table: HTMLTableElement) => shown<HTMLTableRowElement>(table, "tr", "table");
export const cellsOf = (row: HTMLTableRowElement) => shown<HTMLTableCellElement>(row, "td, th", "tr");

/** Whether a point is on a table, or just beside it. */
export function reaches(table: HTMLTableElement, x: number, y: number): boolean {
  const rect = visibleRect(table);
  return x >= rect.left - REACH.left && x <= rect.right + REACH.right && y >= rect.top - REACH.top && y <= rect.bottom + REACH.bottom;
}

/** The table under a point (or just beside it). */
export function tableAt(view: EditorView, x: number, y: number): HTMLTableElement | null {
  for (const table of view.dom.querySelectorAll("table")) if (reaches(table, x, y)) return table;
  return null;
}

// By node type and name, as `instanceof` can't tell an element of another window (an editor in an iframe).
const isElement = (node: Node): node is Element => node.nodeType === 1;
const isTable = (element: Element): element is HTMLTableElement => element.nodeName === "TABLE";

/** The table drawn for the node at `pos`. */
export function tableElement(view: EditorView, pos: number): HTMLTableElement | null {
  const dom = view.nodeDOM(pos);
  return dom && isElement(dom) ? (isTable(dom) ? dom : dom.querySelector("table")) : null;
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
export function visibleRect(table: HTMLTableElement): DOMRect {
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
  const cells = rows[0] ? cellsOf(rows[0]) : [];
  if (!rows.length || !cells.length) return null;
  // The first line the point is before the end of; past the last, the last.
  const nearest = (rects: DOMRect[], at: number, end: "bottom" | "right") => {
    const i = rects.findIndex((r) => at < r[end]);
    return i === -1 ? rects.length - 1 : i;
  };
  const rowRects = rows.map((r) => r.getBoundingClientRect());
  const cellRects = cells.map((c) => c.getBoundingClientRect());
  const row = nearest(rowRects, y, "bottom");
  const column = nearest(cellRects, x, "right");
  const pos = tablePos(view, table);
  const rowRect = rowRects[row];
  const columnRect = cellRects[column];
  if (pos < 0 || !rowRect || !columnRect) return null;
  return {
    pos,
    rect,
    visible,
    row: { index: row, count: rows.length, rect: rowRect },
    column: { index: column, count: cells.length, rect: columnRect },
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

/** Something to position a part against: `@editor-components/react`'s `VirtualAnchor`. */
export type TableAnchor = VirtualAnchor;

/** Whether two edges are the same, to within rounding. */
const near = (a: number, b: number) => Math.abs(a - b) < 1;

/**
 * Where a part of the hovered table's controls goes, as an edge of the table to place it on: a
 * grip on the left edge of the row (axis "row") or the top edge of the column ("column"); a "+"
 * bar along the bottom edge ("row") or the right edge ("column"); the corner, at the bottom right.
 * Zero-width or zero-height rects, so a part centred on one sits across the edge.
 *
 * A table wider than its scroll area places them on the part it shows, as if they scrolled with it:
 * the row's grip and the row bar keep to what's in view, and `null` for a part scrolled out of view
 * (the column's grip on a column out of view; the column bar and the corner until the table's right
 * edge is in view). Don't show a part with no anchor.
 *
 * Pass `controls.dragging`: the bar or corner being dragged keeps its place on the table's edge even
 * as the table grows past the scroll area, so the drag keeps the part it holds.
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
  return { getBoundingClientRect: () => box };
}
