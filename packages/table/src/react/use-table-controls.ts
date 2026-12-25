import { elementAnchor, useEditorState, useEditorView, useExtension, type VirtualAnchor } from "@editor-components/react";
import { useIsomorphicLayoutEffect } from "@editor-components/react/utils";
import { type TableAxis, type TableLine, table as tables, table } from "@editor-components/table";
import { hasTableHeader, tableLineLanding } from "#internal";
import type { EditorState } from "prosemirror-state";
import { type Command, type MenuItem, mode } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";
import { CellSelection, type Rect, TableMap } from "prosemirror-tables";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type Drag,
  type Move,
  type TableDragProps,
  type TableMove,
  type HoveredTable,
  measureTable,
  reaches,
  same,
  tableAtPoint,
  tableElement,
  tablePos,
  lineCell,
  lineIndex,
  moveTarget,
  usePointerDrag,
  COLUMN_STEP,
  dragged,
  dragLineCount,
  type Lines,
  ROW_STEP,
  rowsOf,
} from "./drag";
import { previewViews } from "./preview";

/** What `useTableMove` gives `useTableControls`. */
interface TableLineMove {
  /** The row or column on its way, once the pointer has moved it. */
  moving: TableMove | null;
  getMoveProps: (axis: TableAxis) => TableDragProps;
  /** End the move: put the line where it was dropped, or with `commit` false leave it. */
  finishMove: (commit: boolean) => void;
}

/**
 * Dragging a grip to move its row or column: the line goes where it is dropped,
 * never before a header, as one undo step; Escape drops the move.
 */
function useTableMove(view: EditorView | null, hovered: HoveredTable | null, move: RefObject<Move | null>): TableLineMove {
  const [target, setTarget] = useState<TableMove | null>(null);
  const follow = useCallback((m: Move, e: { clientX: number; clientY: number }, view: EditorView) => {
    const pos = tablePos(view, m.table);
    // The line pressed, wherever another peer's edit has put it since.
    const from = pos >= 0 ? lineIndex(view, pos, m.axis, m.cell) : null;
    if (from === null) return;
    m.from = from;
    const node = view.state.doc.nodeAt(pos);
    const landing = (to: number) => (node ? (tableLineLanding(node, m.axis, m.from, to)?.at ?? null) : null);
    const wanted = moveTarget(m.table, m.axis, m.from, e.clientX, e.clientY, landing);
    // Where it can't go (before a header row), it stays where it is.
    const fits = wanted && pos >= 0 && (wanted.to === m.from || table.moveLineAt(pos, { axis: m.axis, index: m.from }, wanted.to)(view.state));
    const next = fits ? wanted : moveTarget(m.table, m.axis, m.from, m.x, m.y, landing);
    const over = next && lineCell(view, pos, m.axis, next.to);
    if (!next || !over) return;
    m.to = next.to;
    m.over = over;
    setTarget((prev) => (prev?.to === next.to ? prev : next));
  }, []);
  const end = useCallback((m: Move, commit: boolean, view: EditorView) => {
    const pos = tablePos(view, m.table);
    // Both lines found again: another peer may have added or taken lines since the pointer last moved.
    const from = pos >= 0 ? lineIndex(view, pos, m.axis, m.cell) : null;
    const to = pos >= 0 ? lineIndex(view, pos, m.axis, m.over) : null;
    if (commit && from !== null && to !== null) table.moveLineAt(pos, { axis: m.axis, index: from }, to)(view.state, view.dispatch);
    view.focus();
  }, []);
  const { active, propsFor, finish } = usePointerDrag(view, move, { follow, end });

  const getMoveProps = useCallback(
    (axis: TableAxis) =>
      propsFor((e, view) => {
        const table = hovered && tableElement(view, hovered.pos);
        const from = hovered?.[axis].index;
        const cell = hovered && from !== undefined && lineCell(view, hovered.pos, axis, from);
        if (!table || from === undefined || !cell) return null;
        setTarget(null);
        return { pointerId: e.pointerId, x: e.clientX, y: e.clientY, table, axis, from, cell, to: from, over: cell, moved: false };
      }),
    [hovered, propsFor],
  );

  return { moving: active ? target : null, getMoveProps, finishMove: finish };
}

/** What `useTableResize` gives `useTableControls`. */
interface TableResize {
  /** Which lines the drag is adding or removing, while one is. */
  dragging: readonly TableAxis[] | null;
  getDragProps: (axes: readonly TableAxis[]) => TableDragProps;
  /** End the drag: make what it previewed, or with `commit` false drop it. */
  finish: (commit: boolean) => void;
}

/**
 * Show the drag's table with `target` lines added per axis (negative: removed): a preview in this
 * editor alone, which changes nothing in the document, so other peers see nothing until the drag ends.
 */
function preview(view: EditorView, d: Drag, target: Lines | null) {
  const pos = tablePos(view, d.table);
  if (pos >= 0) table.previewResizeAt(pos, target)(view.state, view.dispatch);
}

/**
 * Dragging a "+" bar or the corner to add or remove lines: a preview in this editor alone while it
 * runs, made on release as one transaction and one undo step; Escape drops it.
 */
function useTableResize(view: EditorView | null, hovered: HoveredTable | null, drag: RefObject<Drag | null>): TableResize {
  const [axes, setAxes] = useState<readonly TableAxis[]>([]);
  const follow = useCallback((d: Drag, e: { clientX: number; clientY: number }, view: EditorView) => {
    const target = { row: 0, column: 0 };
    for (const axis of d.axes) target[axis] = dragLineCount(axis === "row" ? e.clientY - d.y : e.clientX - d.x, d.step[axis]);
    preview(view, d, target);
  }, []);
  const end = useCallback((d: Drag, commit: boolean, view: EditorView) => {
    const at = dragged(view, d);
    // Making the change ends the preview in the same transaction; with nothing to make, it just ends.
    if (!(commit && at && table.resizeAt(at.pos, at.added)(view.state, view.dispatch))) preview(view, d, null);
  }, []);
  const { active, propsFor, finish } = usePointerDrag(view, drag, { follow, end });

  const getDragProps = useCallback(
    (axes: readonly TableAxis[]) =>
      propsFor((e, view) => {
        if (!hovered || view.state.doc.nodeAt(hovered.pos)?.type.spec.tableRole !== "table") return null;
        const table = tableElement(view, hovered.pos);
        if (!table) return null;
        const rows = rowsOf(table);
        const rowHeight = rows[rows.length - 1]?.getBoundingClientRect().height;
        setAxes(axes);
        return { pointerId: e.pointerId, x: e.clientX, y: e.clientY, table, axes, step: { row: rowHeight || ROW_STEP, column: COLUMN_STEP }, moved: false };
      }),
    [hovered, propsFor],
  );

  return { dragging: active ? axes : null, getDragProps, finish };
}

export type { TableDragProps, TableMove } from "./drag";
export { type HoveredTable, type TableAnchor, tableAnchor } from "./drag";

/** The cells selected in the table at `tablePos`, or null when the selection isn't cells of it. */
function selectedCells(state: EditorState, tablePos: number): Rect | null {
  const { selection } = state;
  if (!(selection instanceof CellSelection) || selection.$anchorCell.start(-1) !== tablePos + 1) return null;
  const map = TableMap.get(selection.$anchorCell.node(-1));
  return map.rectBetween(selection.$anchorCell.pos - tablePos - 1, selection.$headCell.pos - tablePos - 1);
}

/** Where a line is in a rectangle of cells: rows count from its top, columns from its left. */
const lineStart = (rect: Rect, axis: TableAxis) => (axis === "row" ? rect.top : rect.left);

/**
 * A row's or column's menu, open: which line, and the grip it hangs from. The hook keeps its table's
 * element, so `run` finds the table wherever edits meanwhile have moved it.
 */
export interface TableMenu {
  line: TableLine;
  /** The grip it hangs from, to position the menu against. */
  anchor: VirtualAnchor;
}

/**
 * Why the menu opens or closes: Base UI's `onOpenChange` details, or, to open it, which line's grip
 * (`axis`, of the hovered table) and the element to hang it from (`trigger`).
 */
export interface TableMenuChange {
  reason?: string | undefined;
  axis?: TableAxis | undefined;
  trigger?: Element | null | undefined;
}

/**
 * A command for a line of the table at `tablePos`: one of the root's (`table.duplicateLineAt`,
 * `table.removeLineAt`), or `(pos, line) => table.insertLineAt(pos, line, "before")`.
 */
export type TableLineCommand = (tablePos: number, line: TableLine) => Command;

/** An item of a row's or column's menu: `command` on the open menu's line, with an item's words (as `MenuItem`'s). */
export interface TableLineItem {
  /** What names it among the others: `"duplicate"`. */
  name: string;
  /** Its name, in English, a phrase: `"Duplicate"`. */
  label: string;
  /** What it does to the line. */
  command: TableLineCommand;
  /** A line on what it does, for a tooltip. */
  title?: string | undefined;
  /** The icon an app draws for it, by name in the app's own set. */
  icon?: string | undefined;
}

/** The hovered table and its open menu, and what can be done to them; what `TableControls`' parts are built from. */
export interface UseTableControls {
  /** The table under the pointer, with its rows' and columns' boxes, or null. */
  hovered: HoveredTable | null;
  /** Whether the hovered table (or the open menu's) has a header row and a header column: for the menu's switches. */
  header: { row: boolean; column: boolean } | null;
  /** The line the menu is open for. */
  menu: TableMenu | null;
  /** Whether the row or column menu is open. */
  menuOpen: boolean;
  /**
   * Base UI's `onOpenChange`. Opening takes the hovered table's line on `details.axis`, selects it,
   * and hangs the menu from `details.trigger`; a grip does this. Closing gives the text its focus
   * back, unless a click or focus went elsewhere.
   */
  setMenuOpen: (open: boolean, details?: TableMenuChange) => void;
  /**
   * The open menu's items, for `useMenuItems`: each runs its command on the menu's line, closes the
   * menu and gives the text its focus back, and is offered only where it applies (the only row or
   * column can't be deleted, and nothing goes in before a header row or column).
   */
  lineItems: (items: readonly TableLineItem[]) => readonly MenuItem[];
  /** Turn the header row or header column on or off: of the open menu's table, or else the hovered one. */
  toggleHeader: (axis: TableAxis) => void;
  /** Add a row under the hovered table, or a column at its right. */
  append: (axis: TableAxis) => void;
  /** Which lines a drag on a "+" bar or the corner is adding or removing, while one is. */
  dragging: readonly TableAxis[] | null;
  /** The row or column a grip is dragging to a new place, once the pointer has moved it. */
  moving: TableMove | null;
  /**
   * Pointer handlers that make a grip a drag handle for its line: dragged along the
   * table, the row (or column) goes where it's dropped (`table.moveLineAt`, one undo step), never before
   * a header. A press that doesn't move stays a click, which opens the menu; Escape drops the move.
   */
  getMoveProps: (axis: TableAxis) => TableDragProps;
  /**
   * Pointer handlers that make a part a drag handle for lines of these axes: dragging out shows the
   * rows (or columns) it adds as it goes, dragging back in hides the empty ones at the end it removes,
   * never one with something in it. Until the release that is a preview in this editor alone
   * (`tables.previewResizeAt`); the release makes it, as one transaction and one undo step. A press that
   * doesn't move stays a click.
   */
  getDragProps: (axes: readonly TableAxis[]) => TableDragProps;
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
  const drag = useRef<Drag | null>(null);
  const move = useRef<Move | null>(null);
  const { dragging, getDragProps, finish } = useTableResize(view, hovered, drag);
  const { moving, getMoveProps, finishMove } = useTableMove(view, hovered, move);
  // The document only while a table is hovered or dragged, so typing elsewhere renders nothing.
  const doc = useEditorState((state) => (hovered || dragging ? state.doc : null));
  const { menu, menuOpen, menuTable, setMenuOpen, lineItems } = useTableMenu(view, hovered);
  useHoverTracking(view, doc, setHovered, { drag, move, menuOpen });

  const toggleHeader = useCallback(
    (axis: TableAxis) => {
      const pos = view && menuTable.current ? tablePos(view, menuTable.current) : (hovered?.pos ?? -1);
      if (view && mode.isEditable(view.state) && pos >= 0) tables.toggleHeaderAt(pos, axis)(view.state, view.dispatch);
    },
    [view, hovered, menuTable],
  );
  const append = useCallback(
    (axis: TableAxis) => {
      if (view && mode.isEditable(view.state) && hovered) tables.appendLineAt(hovered.pos, axis)(view.state, view.dispatch);
    },
    [view, hovered],
  );

  // Unmounting mid-drag drops it.
  const drop = () => {
    finish(false);
    finishMove(false);
  };
  const dropRef = useRef(drop);
  dropRef.current = drop;
  useEffect(() => () => dropRef.current(), []);

  const pos = view && menu && menuTable.current ? tablePos(view, menuTable.current) : (hovered?.pos ?? -1);
  const table = view && doc && pos >= 0 ? doc.nodeAt(pos) : null;
  const header = useMemo(
    () => (table?.type.spec.tableRole === "table" ? { row: hasTableHeader(table, "row"), column: hasTableHeader(table, "column") } : null),
    [table],
  );

  return { hovered, header, menu, menuOpen: menu !== null, setMenuOpen, lineItems, toggleHeader, append, dragging, getDragProps, moving, getMoveProps };
}

/**
 * Measures the table under the pointer as it moves, the page scrolls and the document changes, into
 * `setHovered`; a key press hides the controls. While a drag is on, the controls stay on its table,
 * and while a menu is open, on its grip.
 */
function useHoverTracking(
  view: EditorView | null,
  doc: unknown,
  setHovered: (next: HoveredTable | null) => void,
  { drag, move, menuOpen }: { drag: RefObject<Drag | null>; move: RefObject<Move | null>; menuOpen: RefObject<boolean> },
) {
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // The table the controls are on, so a change measures it alone rather than looking through every table.
  const hoveredTable = useRef<HTMLTableElement | null>(null);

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
      table ??= tableAtPoint(view, p.x, p.y);
      hoveredTable.current = table;
      setHovered(table ? measureTable(view, table, p.x, p.y) : null);
    },
    [view, setHovered, drag, move],
  );

  useEffect(() => {
    if (!view) return;
    const update = () => {
      if (!menuOpen.current) measure(false);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pointer.current = { x: e.clientX, y: e.clientY };
      update();
    };
    const key = () => {
      if (drag.current) return;
      pointer.current = null;
      if (!menuOpen.current) measure(false);
    };
    const win = view.dom.ownerDocument.defaultView;
    win?.addEventListener("pointermove", onMove, { passive: true });
    win?.addEventListener("scroll", update, { capture: true, passive: true });
    view.dom.addEventListener("keydown", key);
    return () => {
      win?.removeEventListener("pointermove", onMove);
      win?.removeEventListener("scroll", update, { capture: true });
      view.dom.removeEventListener("keydown", key);
    };
  }, [view, measure, drag, menuOpen]);

  // After a change the table may have grown or moved: measure it again under the pointer.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `doc` is what moves the tables.
  useIsomorphicLayoutEffect(() => {
    if (pointer.current && !menuOpen.current) measure(true);
  }, [doc, measure, menuOpen]);
}

/** The row or column menu of the hovered table: opening it on a grip, and running a command on its line. */
function useTableMenu(view: EditorView | null, hovered: HoveredTable | null) {
  const [menu, setMenu] = useState<TableMenu | null>(null);
  // While a menu is open its grip stays put (the menu hangs from it). A ref, so a measure right
  // after an action already sees the menu closed.
  const menuOpen = useRef(false);
  const menuTable = useRef<HTMLTableElement | null>(null);
  // How far the menu's line is into the cells it selected, which follow the line through another
  // peer's edits: its index when the menu opened may be another line's by the time it runs.
  const menuOffset = useRef(0);

  const closeMenu = useCallback(
    (focusText: boolean) => {
      if (!menuOpen.current) return;
      menuOpen.current = false;
      menuTable.current = null;
      setMenu(null);
      if (focusText) view?.focus();
    },
    [view],
  );
  const setMenuOpen = useCallback(
    (open: boolean, details: TableMenuChange = {}) => {
      if (!open) return closeMenu(details.reason !== "outside-press" && details.reason !== "focus-out");
      const { axis = "row", trigger } = details;
      if (!view || !mode.isEditable(view.state) || !hovered || !trigger) return;
      const at = axis === "row" ? hovered.row : hovered.column;
      const line = { axis, index: at.index };
      if (!tables.selectLineAt(hovered.pos, line)(view.state, view.dispatch)) return;
      const cells = selectedCells(view.state, hovered.pos);
      menuOffset.current = cells ? line.index - lineStart(cells, axis) : 0;
      menuOpen.current = true;
      menuTable.current = tableElement(view, hovered.pos);
      setMenu({ line, anchor: elementAnchor(() => trigger) });
    },
    [view, hovered, closeMenu],
  );
  /** The open menu's table and line in `state`, or null once its cells are no longer selected. */
  const menuLine = useCallback(
    (state: EditorState): { pos: number; line: TableLine } | null => {
      if (!view || !mode.isEditable(state) || !menu || !menuTable.current) return null;
      const pos = tablePos(view, menuTable.current);
      const cells = pos >= 0 ? selectedCells(state, pos) : null;
      if (!cells) return null;
      const { axis } = menu.line;
      return { pos, line: { axis, index: lineStart(cells, axis) + menuOffset.current } };
    },
    [view, menu],
  );
  const lineItems = useCallback(
    (items: readonly TableLineItem[]): readonly MenuItem[] =>
      items.map(({ command, ...item }) => {
        const applies = (state: EditorState) => {
          const at = menuLine(state);
          return !!at && command(at.pos, at.line)(state);
        };
        return {
          ...item,
          select: applies,
          run: (state, dispatch) => {
            const at = menuLine(state);
            if (!at || !dispatch) return !!at && command(at.pos, at.line)(state);
            closeMenu(false);
            command(at.pos, at.line)(state, dispatch);
            view?.focus();
            return true;
          },
        };
      }),
    [view, menuLine, closeMenu],
  );
  return { menu, menuOpen, menuTable, setMenuOpen, lineItems };
}
