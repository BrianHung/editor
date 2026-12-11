import { elementAnchor, useEditorState, useEditorView, useExtension, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import {
  type PointerEvent as ReactPointerEvent,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  appendTableLine,
  moveTableLine,
  previewTableResize,
  resizeTable,
  selectTableLine,
  type TableAxis,
  type TableLine,
  type TableLineAction,
  actOnTableLine,
  tableResizePreviewOf,
  toggleTableHeader,
} from "@editor-components/table";
import type { Node } from "prosemirror-model";
import { columnIsHeader, rowIsHeader, TableMap } from "prosemirror-tables";
import { defineTablePreviewViews } from "./preview";

/** How far outside a table the pointer still counts as on it: room for its grips and "+" bars. */
/** The preview's widgets as React elements, one extension for every hook. */
const previewViews = defineTablePreviewViews();

const REACH = { left: 16, top: 16, right: 28, bottom: 28 };
/** How far a drag goes per column it adds: its new columns' width. Rows go by the last row's height. */
const COLUMN_STEP = 120;
/** A row's step when the table isn't laid out. */
const ROW_STEP = 32;
/** How far the pointer moves on a "+" bar before the press is a drag rather than a click. */
const DRAG_SLOP = 3;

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

/** Whether a table's first row and first column are prosemirror-tables' header cells. */
function headersOf(table: Node) {
  const map = TableMap.get(table);
  return { row: rowIsHeader(map, table, 0), column: columnIsHeader(map, table, 0) };
}

/**
 * A drawn table's rows, or a row's cells, as they show: with the ones a previewed resize adds (its
 * widgets, which a React editor wraps in an element of their own) and without the ones it hides.
 */
function shown<T extends Element>(parent: Element, selector: string, owner: string): T[] {
  return [...parent.querySelectorAll<T>(selector)].filter((el) => el.closest(owner) === parent && el.getAttribute("data-table-preview") !== "removed");
}
const rowsOf = (table: HTMLTableElement) => shown<HTMLTableRowElement>(table, "tr", "table");
const cellsOf = (row: HTMLTableRowElement) => shown<HTMLTableCellElement>(row, "td, th", "tr");

/** Whether a point is on a table, or just beside it. */
function reaches(table: HTMLTableElement, x: number, y: number): boolean {
  const rect = visibleRect(table);
  return x >= rect.left - REACH.left && x <= rect.right + REACH.right && y >= rect.top - REACH.top && y <= rect.bottom + REACH.bottom;
}

/** The table under a point (or just beside it). */
function tableAt(view: EditorView, x: number, y: number): HTMLTableElement | null {
  for (const table of view.dom.querySelectorAll("table")) if (reaches(table, x, y)) return table;
  return null;
}

/** The table drawn for the node at `pos`. */
function tableElement(view: EditorView, pos: number): HTMLTableElement | null {
  const dom = view.nodeDOM(pos);
  if (dom instanceof HTMLTableElement) return dom;
  return dom instanceof HTMLElement ? dom.querySelector("table") : null;
}

/**
 * Where a drawn table's node is now, or -1 when it's no longer in the editor. Read when acting
 * rather than kept from when the controls opened: edits above the table (a collaborator's, say)
 * move it in the meantime.
 */
function tablePos(view: EditorView, table: HTMLTableElement): number {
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
function measureTable(view: EditorView, table: HTMLTableElement, x: number, y: number): HoveredTable | null {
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
function same(a: HoveredTable | null, b: HoveredTable | null): boolean {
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

/** A row's or column's menu, open: which line of which table, and the grip it hangs from. */
export interface OpenTableMenu {
  /** The table's position when the menu opened; `act` finds it again, so edits meanwhile don't matter. */
  pos: number;
  line: TableLine;
  /** The grip it hangs from, to position the menu against. */
  anchor: VirtualAnchor;
}

/**
 * Why the menu opens or closes: Base UI's `onOpenChange` details, or, to open it, which line's grip
 * (`axis`, of the hovered table) and the element to hang it from (`trigger`).
 */
export interface TableMenuChange {
  reason?: string;
  axis?: TableAxis;
  trigger?: Element | null;
}

/** The hovered table and its open menu, and what can be done to them; what `TableControls`' parts are built from. */
export interface UseTableControls {
  hovered: HoveredTable | null;
  /** Whether the hovered table (or the open menu's) has a header row and a header column: for the menu's switches. */
  header: { row: boolean; column: boolean } | null;
  /** The line the menu is open for. */
  menu: OpenTableMenu | null;
  menuOpen: boolean;
  /**
   * Base UI's `onOpenChange`. Opening takes the hovered table's line on `details.axis`, selects it,
   * and hangs the menu from `details.trigger`; a grip does this. Closing gives the text its focus
   * back, unless a click or focus went elsewhere.
   */
  setMenuOpen: (open: boolean, details?: TableMenuChange) => void;
  /**
   * Whether an action can run on the open menu's line: the only row or column can't be deleted, and
   * nothing goes in before a header row or column.
   */
  can: (action: TableLineAction) => boolean;
  /** Run an action on the open menu's line, close the menu, and give the text its focus back. */
  act: (action: TableLineAction) => void;
  /** Turn the hovered table's header row or header column on or off. */
  toggleHeader: (axis: TableAxis) => void;
  /** Add a row under the hovered table, or a column at its right. */
  append: (axis: TableAxis) => void;
  /** Which lines a drag on a "+" bar or the corner is adding or removing, while one is. */
  dragging: readonly TableAxis[] | null;
  /** The row or column a grip is dragging to a new place, once the pointer has moved it. */
  moving: TableMove | null;
  /**
   * Pointer handlers that make a grip a drag handle for its line, as Notion's are: dragged along the
   * table, the row (or column) goes where it's dropped (`moveTableLine`, one undo step), never before
   * a header. A press that doesn't move stays a click, which opens the menu; Escape drops the move.
   */
  getMoveProps: (axis: TableAxis) => TableDragProps;
  /**
   * Pointer handlers that make a part a drag handle for lines of these axes: dragging out shows the
   * rows (or columns) it adds as it goes, dragging back in hides the empty ones at the end it removes,
   * never one with something in it. Until the release that is a preview in this editor alone
   * (`previewTableResize`); the release makes it, as one transaction and one undo step. A press that
   * doesn't move stays a click.
   */
  getDragProps: (axes: readonly TableAxis[]) => TableDragProps;
}

/** What `getDragProps` gives a part to spread on itself. */
export interface TableDragProps {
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

type Lines = Record<TableAxis, number>;

/** A drag on a "+" bar or the corner, from the press to the release. */
interface Drag {
  pointerId: number;
  x: number;
  y: number;
  /** The table's element, to find its node however the document around it changes. */
  table: HTMLTableElement;
  axes: readonly TableAxis[];
  /** How far the pointer goes per line. */
  step: Lines;
  moved: boolean;
}

/** A grip's drag, from the press to the release. */
interface Move {
  pointerId: number;
  x: number;
  y: number;
  table: HTMLTableElement;
  axis: TableAxis;
  from: number;
  to: number;
  moved: boolean;
}

/**
 * Where a line moved to the pointer lands: the index of the line under it, and the edge between lines
 * it goes to, the far one of that line when it moves down (or right).
 */
function moveTarget(table: HTMLTableElement, axis: TableAxis, from: number, x: number, y: number): TableMove | null {
  const rows = rowsOf(table);
  const lines = (axis === "row" ? rows : rows[0] ? cellsOf(rows[0]) : []).map((el) => el.getBoundingClientRect());
  const end = axis === "row" ? "bottom" : "right";
  const found = lines.findIndex((r) => (axis === "row" ? y : x) < r[end]);
  const to = found === -1 ? lines.length - 1 : found;
  const line = lines[to];
  if (!line) return null;
  const visible = visibleRect(table);
  const box =
    axis === "row"
      ? new DOMRect(visible.left, to > from ? line.bottom : line.top, visible.width, 0)
      : new DOMRect(to > from ? line.right : line.left, visible.top, 0, visible.height);
  return { axis, from, to, anchor: { getBoundingClientRect: () => box } };
}

/**
 * How many lines a drag of `distance` pixels past where it started adds (negative: removes), when
 * each line is `step` pixels: a line once the pointer is a quarter of one past the start, then one
 * more every `step`.
 */
function dragLineCount(distance: number, step: number): number {
  if (!(step > 0)) return 0;
  const lines = Math.max(0, Math.ceil((Math.abs(distance) - step / 4) / step));
  return distance < 0 && lines > 0 ? -lines : lines;
}

/** Where a drag's table is now, and how many lines its preview adds (negative: removes). */
function dragged(view: EditorView, d: Drag): { pos: number; added: Lines } | null {
  const pos = tablePos(view, d.table);
  if (pos < 0) return null;
  const preview = tableResizePreviewOf(view.state);
  return { pos, added: preview?.pos === pos ? { row: preview.row, column: preview.column } : { row: 0, column: 0 } };
}

/**
 * Tracks the table under the pointer in the nearest `<Editor.Root>`. Touch doesn't hover, so they
 * show only for a mouse or pen; typing hides them until the pointer moves again.
 */
export function useTableControls(): UseTableControls {
  const view = useEditorView();
  // What a drag previews, drawn as React draws the table.
  useExtension(previewViews);
  const [hovered, setHoveredState] = useState<HoveredTable | null>(null);
  const setHovered = useCallback((next: HoveredTable | null) => setHoveredState((prev) => (same(prev, next) ? prev : next)), []);
  const [menu, setMenu] = useState<OpenTableMenu | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // While a menu is open its grip stays put (the menu hangs from it). A ref, so a measure right
  // after an action already sees the menu closed.
  const menuOpen = useRef(false);
  const menuTable = useRef<HTMLTableElement | null>(null);
  // The table the controls are on, so a change measures it alone rather than looking through every table.
  const hoveredTable = useRef<HTMLTableElement | null>(null);

  const drag = useRef<Drag | null>(null);
  // A drag just ended, so the click its release makes isn't one.
  const justDragged = useRef(false);
  const [dragging, setDragging] = useState<readonly TableAxis[] | null>(null);
  const move = useRef<Move | null>(null);
  const [moving, setMoving] = useState<TableMove | null>(null);
  // The document only while a table is hovered or dragged, so typing elsewhere renders nothing.
  const doc = useEditorState((state) => (hovered || dragging ? state.doc : null));

  /**
   * Measure the table under the pointer. While dragging, the controls stay on the dragged table
   * however far the pointer goes; with `known`, the table they are on is measured, unless it has
   * moved from under the pointer.
   */
  const measure = useCallback(
    (known: boolean) => {
      // A grip being dragged stays on its line, wherever the pointer takes it.
      if (move.current) return;
      const p = pointer.current;
      if (!view || !p) return setHovered(null);
      let table = drag.current?.table ?? (known ? hoveredTable.current : null);
      if (table && !drag.current && (!view.dom.contains(table) || !reaches(table, p.x, p.y))) table = null;
      table ??= tableAt(view, p.x, p.y);
      hoveredTable.current = table;
      setHovered(table ? measureTable(view, table, p.x, p.y) : null);
    },
    [view, setHovered],
  );

  useEffect(() => {
    if (!view) return;
    const update = () => {
      if (!menuOpen.current) measure(false);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pointer.current = { x: e.clientX, y: e.clientY };
      update();
    };
    const key = () => {
      if (drag.current) return;
      pointer.current = null;
      if (!menuOpen.current) measure(false);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", update, { capture: true, passive: true });
    view.dom.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", update, { capture: true });
      view.dom.removeEventListener("keydown", key);
    };
  }, [view, measure]);

  // After a change the table may have grown or moved: measure it again under the pointer.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `doc` is what moves the tables.
  useLayoutEffect(() => {
    if (pointer.current && !menuOpen.current) measure(true);
  }, [doc, measure]);

  const closeMenu = useCallback(
    (focusText: boolean) => {
      if (!menuOpen.current) return;
      menuOpen.current = false;
      setMenu(null);
      if (focusText) view?.focus();
    },
    [view],
  );
  const setMenuOpen = useCallback(
    (open: boolean, details: TableMenuChange = {}) => {
      if (!open) return closeMenu(details.reason !== "outside-press" && details.reason !== "focus-out");
      const { axis = "row", trigger } = details;
      if (!view?.editable || !hovered || !trigger) return;
      const at = axis === "row" ? hovered.row : hovered.column;
      const line = { axis, index: at.index };
      if (!selectTableLine(hovered.pos, line)(view.state, view.dispatch)) return;
      menuOpen.current = true;
      menuTable.current = tableElement(view, hovered.pos);
      setMenu({ pos: hovered.pos, line, anchor: elementAnchor(() => trigger) });
    },
    [view, hovered, closeMenu],
  );
  const can = useCallback(
    (action: TableLineAction) => {
      const pos = view && menu && menuTable.current ? tablePos(view, menuTable.current) : -1;
      return pos >= 0 && !!view && !!menu && actOnTableLine(pos, menu.line, action)(view.state);
    },
    [view, menu],
  );
  const act = useCallback(
    (action: TableLineAction) => {
      if (!view || !menu) return;
      closeMenu(false);
      const pos = menuTable.current ? tablePos(view, menuTable.current) : -1;
      if (pos >= 0) actOnTableLine(pos, menu.line, action)(view.state, view.dispatch);
      view.focus();
    },
    [view, menu, closeMenu],
  );
  const toggleHeader = useCallback(
    (axis: TableAxis) => {
      const pos = view && menuTable.current ? tablePos(view, menuTable.current) : (hovered?.pos ?? -1);
      if (view?.editable && pos >= 0) toggleTableHeader(pos, axis)(view.state, view.dispatch);
    },
    [view, hovered],
  );
  const append = useCallback(
    (axis: TableAxis) => {
      if (view?.editable && hovered) appendTableLine(hovered.pos, axis)(view.state, view.dispatch);
    },
    [view, hovered],
  );

  /**
   * Show the drag's table with `target` lines added per axis (negative: removed): a preview in this
   * editor alone, which changes nothing in the document, so other peers see nothing until the drag ends.
   */
  const preview = useCallback(
    (d: Drag, target: Lines | null) => {
      if (!view || view.isDestroyed) return;
      const pos = tablePos(view, d.table);
      if (pos >= 0) previewTableResize(pos, target)(view.state, view.dispatch);
    },
    [view],
  );

  /** End the drag: make what it previewed, as one transaction and one undo step, or with `commit` false drop it. */
  const finish = useCallback(
    (commit: boolean) => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      setDragging(null);
      if (!d.moved) return;
      justDragged.current = true;
      if (!view || view.isDestroyed) return;
      const at = dragged(view, d);
      // Making the change ends the preview in the same transaction; with nothing to make, it just ends.
      if (!(commit && at && resizeTable(at.pos, at.added)(view.state, view.dispatch))) preview(d, null);
    },
    [view, preview],
  );

  const getDragProps = useCallback(
    (axes: readonly TableAxis[]): TableDragProps => ({
      onPointerDown: (e) => {
        justDragged.current = false;
        // Touch scrolls the page instead (and a tap is still a click); only a mouse or pen drags.
        if (e.button !== 0 || e.pointerType === "touch" || drag.current || !view?.editable || !hovered) return;
        const table = view.state.doc.nodeAt(hovered.pos);
        if (table?.type.spec.tableRole !== "table") return;
        const element = tableElement(view, hovered.pos);
        if (!element) return;
        const rows = rowsOf(element);
        const rowHeight = rows[rows.length - 1]?.getBoundingClientRect().height;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        drag.current = {
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          table: element,
          axes,
          step: { row: rowHeight || ROW_STEP, column: COLUMN_STEP },
          moved: false,
        };
      },
      onPointerMove: (e) => {
        const d = drag.current;
        if (!d || e.pointerId !== d.pointerId) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.moved) {
          if (Math.hypot(dx, dy) < DRAG_SLOP) return;
          d.moved = true;
          setDragging(d.axes);
        }
        const target = { row: 0, column: 0 };
        for (const axis of d.axes) target[axis] = dragLineCount(axis === "row" ? dy : dx, d.step[axis]);
        preview(d, target);
      },
      onPointerUp: (e) => {
        if (drag.current?.pointerId === e.pointerId) finish(true);
      },
      onPointerCancel: (e) => {
        if (drag.current?.pointerId === e.pointerId) finish(false);
      },
      // After a release the drag is already over; lost any other way (the part went away), it's undone.
      onLostPointerCapture: (e) => {
        if (drag.current?.pointerId === e.pointerId) finish(false);
      },
      onClickCapture: (e) => {
        if (!justDragged.current) return;
        justDragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
    }),
    [view, hovered, preview, finish],
  );

  /** End a grip's drag: move its line where it was dropped, or with `commit` false leave it. */
  const finishMove = useCallback(
    (commit: boolean) => {
      const m = move.current;
      if (!m) return;
      move.current = null;
      setMoving(null);
      if (!m.moved) return;
      justDragged.current = true;
      if (!view || view.isDestroyed) return;
      const pos = tablePos(view, m.table);
      if (commit && pos >= 0) moveTableLine(pos, { axis: m.axis, index: m.from }, m.to)(view.state, view.dispatch);
      view.focus();
    },
    [view],
  );

  const getMoveProps = useCallback(
    (axis: TableAxis): TableDragProps => ({
      onPointerDown: (e) => {
        justDragged.current = false;
        if (e.button !== 0 || e.pointerType === "touch" || move.current || !view?.editable || !hovered) return;
        const table = tableElement(view, hovered.pos);
        if (!table) return;
        const from = hovered[axis].index;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        move.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, table, axis, from, to: from, moved: false };
      },
      onPointerMove: (e) => {
        const m = move.current;
        if (!m || e.pointerId !== m.pointerId || !view) return;
        if (!m.moved && Math.hypot(e.clientX - m.x, e.clientY - m.y) < DRAG_SLOP) return;
        m.moved = true;
        const pos = tablePos(view, m.table);
        const target = moveTarget(m.table, axis, m.from, e.clientX, e.clientY);
        // Where it can't go (before a header row), it stays where it is.
        const fits = target && pos >= 0 && (target.to === m.from || moveTableLine(pos, { axis, index: m.from }, target.to)(view.state));
        const next = fits ? target : moveTarget(m.table, axis, m.from, m.x, m.y);
        if (!next) return;
        m.to = next.to;
        setMoving((prev) => (prev?.to === next.to ? prev : next));
      },
      onPointerUp: (e) => {
        if (move.current?.pointerId === e.pointerId) finishMove(true);
      },
      onPointerCancel: (e) => {
        if (move.current?.pointerId === e.pointerId) finishMove(false);
      },
      onLostPointerCapture: (e) => {
        if (move.current?.pointerId === e.pointerId) finishMove(false);
      },
      onClickCapture: (e) => {
        if (!justDragged.current) return;
        justDragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
    }),
    [view, hovered, finishMove],
  );

  // Escape drops a grip's move, as it does a "+" bar's drag.
  useEffect(() => {
    if (!moving) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finishMove(false);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [moving, finishMove]);

  // Escape drops the preview; unmounting mid-drag does too.
  useEffect(() => {
    if (!dragging) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finish(false);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [dragging, finish]);
  const drop = () => {
    finish(false);
    finishMove(false);
  };
  const dropRef = useRef(drop);
  dropRef.current = drop;
  useEffect(() => () => dropRef.current(), []);

  const pos = view && menu && menuTable.current ? tablePos(view, menuTable.current) : (hovered?.pos ?? -1);
  const table = view && doc && pos >= 0 ? doc.nodeAt(pos) : null;
  const header = useMemo(() => (table?.type.spec.tableRole === "table" ? headersOf(table) : null), [table]);

  return { hovered, header, menu, menuOpen: menu !== null, setMenuOpen, can, act, toggleHeader, append, dragging, getDragProps, moving, getMoveProps };
}
