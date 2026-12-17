import { elementAnchor, useEditorState, useEditorView, useExtension, useIsomorphicLayoutEffect, type VirtualAnchor } from "@editor-components/react";
import { appendTableLine, selectTableLine, type TableAxis, type TableLine, toggleTableHeader } from "@editor-components/table";
import { hasTableHeader } from "#internal";
import type { EditorState } from "prosemirror-state";
import type { Command } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";
import { CellSelection, type Rect, TableMap } from "prosemirror-tables";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Drag, Move, TableDragProps, TableMove } from "./drag";
import { type HoveredTable, measureTable, reaches, same, tableAtPoint, tableElement, tablePos } from "./measure";
import { defineTablePreviewViews } from "./preview";
import { useTableMove } from "./use-table-move";
import { useTableResize } from "./use-table-resize";

export type { TableDragProps, TableMove } from "./drag";
export { type HoveredTable, type TableAnchor, tableAnchor } from "./measure";

/** The cells selected in the table at `tablePos`, or null when the selection isn't cells of it. */
function selectedCells(state: EditorState, tablePos: number): Rect | null {
  const { selection } = state;
  if (!(selection instanceof CellSelection) || selection.$anchorCell.start(-1) !== tablePos + 1) return null;
  const map = TableMap.get(selection.$anchorCell.node(-1));
  return map.rectBetween(selection.$anchorCell.pos - tablePos - 1, selection.$headCell.pos - tablePos - 1);
}

/** Where a line is in a rectangle of cells: rows count from its top, columns from its left. */
const lineStart = (rect: Rect, axis: TableAxis) => (axis === "row" ? rect.top : rect.left);

/** The preview's widgets as React elements, one extension for every hook. */
const previewViews = defineTablePreviewViews();

/**
 * A row's or column's menu, open: which line, and the grip it hangs from. The hook keeps its table's
 * element, so `run` finds the table wherever edits meanwhile have moved it.
 */
export interface OpenTableMenu {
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
 * A command for a line of the table at `tablePos`: one of the root's (`duplicateTableLine`,
 * `deleteTableLine`), or `(pos, line) => insertTableLine(pos, line, "before")`.
 */
export type TableLineCommand = (tablePos: number, line: TableLine) => Command;

/** The hovered table and its open menu, and what can be done to them; what `TableControls`' parts are built from. */
export interface UseTableControls {
  /** The table under the pointer, with its rows' and columns' boxes, or null. */
  hovered: HoveredTable | null;
  /** Whether the hovered table (or the open menu's) has a header row and a header column: for the menu's switches. */
  header: { row: boolean; column: boolean } | null;
  /** The line the menu is open for. */
  menu: OpenTableMenu | null;
  /** Whether the row or column menu is open. */
  menuOpen: boolean;
  /**
   * Base UI's `onOpenChange`. Opening takes the hovered table's line on `details.axis`, selects it,
   * and hangs the menu from `details.trigger`; a grip does this. Closing gives the text its focus
   * back, unless a click or focus went elsewhere.
   */
  setMenuOpen: (open: boolean, details?: TableMenuChange) => void;
  /**
   * Whether `command` can run on the open menu's line, for its item: the only row or column can't
   * be deleted, and nothing goes in before a header row or column.
   */
  can: (command: TableLineCommand) => boolean;
  /** Run `command` on the open menu's line, close the menu, and give the text its focus back. */
  run: (command: TableLineCommand) => void;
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
  const { menu, menuOpen, menuTable, setMenuOpen, can, run } = useTableMenu(view, hovered);
  useHoverTracking(view, doc, setHovered, { drag, move, menuOpen });

  const toggleHeader = useCallback(
    (axis: TableAxis) => {
      const pos = view && menuTable.current ? tablePos(view, menuTable.current) : (hovered?.pos ?? -1);
      if (view?.editable && pos >= 0) toggleTableHeader(pos, axis)(view.state, view.dispatch);
    },
    [view, hovered, menuTable],
  );
  const append = useCallback(
    (axis: TableAxis) => {
      if (view?.editable && hovered) appendTableLine(hovered.pos, axis)(view.state, view.dispatch);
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

  return { hovered, header, menu, menuOpen: menu !== null, setMenuOpen, can, run, toggleHeader, append, dragging, getDragProps, moving, getMoveProps };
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
  const [menu, setMenu] = useState<OpenTableMenu | null>(null);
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
      if (!view?.editable || !hovered || !trigger) return;
      const at = axis === "row" ? hovered.row : hovered.column;
      const line = { axis, index: at.index };
      if (!selectTableLine(hovered.pos, line)(view.state, view.dispatch)) return;
      const cells = selectedCells(view.state, hovered.pos);
      menuOffset.current = cells ? line.index - lineStart(cells, axis) : 0;
      menuOpen.current = true;
      menuTable.current = tableElement(view, hovered.pos);
      setMenu({ line, anchor: elementAnchor(() => trigger) });
    },
    [view, hovered, closeMenu],
  );
  /** The open menu's table and line as they are now, or null once its cells are no longer selected. */
  const menuLine = useCallback((): { pos: number; line: TableLine } | null => {
    if (!view?.editable || !menu || !menuTable.current) return null;
    const pos = tablePos(view, menuTable.current);
    const cells = pos >= 0 ? selectedCells(view.state, pos) : null;
    if (!cells) return null;
    const { axis } = menu.line;
    return { pos, line: { axis, index: lineStart(cells, axis) + menuOffset.current } };
  }, [view, menu]);
  const can = useCallback(
    (command: TableLineCommand) => {
      const at = menuLine();
      return !!view && !!at && command(at.pos, at.line)(view.state);
    },
    [view, menuLine],
  );
  const run = useCallback(
    (command: TableLineCommand) => {
      if (!view || !menu) return;
      const at = menuLine();
      closeMenu(false);
      if (at) command(at.pos, at.line)(view.state, view.dispatch);
      view.focus();
    },
    [view, menu, menuLine, closeMenu],
  );
  return { menu, menuOpen, menuTable, setMenuOpen, can, run };
}
