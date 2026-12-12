import { elementAnchor, useEditorState, useEditorView, useExtension, type VirtualAnchor } from "@editor-components/react";
import {
  actOnTableLine,
  appendTableLine,
  selectTableLine,
  type TableAxis,
  type TableLine,
  type TableLineAction,
  toggleTableHeader,
} from "@editor-components/table";
import type { Node } from "prosemirror-model";
import { columnIsHeader, rowIsHeader, TableMap } from "prosemirror-tables";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Drag, Move, TableDragProps, TableMove } from "./drag";
import { type HoveredTable, measureTable, reaches, same, tableAtPoint, tableElement, tablePos } from "./measure";
import { defineTablePreviewViews } from "./preview";
import { useTableMove } from "./use-table-move";
import { useTableResize } from "./use-table-resize";

export type { TableDragProps, TableMove } from "./drag";
export { type HoveredTable, type TableAnchor, tableAnchor } from "./measure";

/** The preview's widgets as React elements, one extension for every hook. */
const previewViews = defineTablePreviewViews();

/** Whether a table's first row and first column are prosemirror-tables' header cells. */
function headersOf(table: Node) {
  const map = TableMap.get(table);
  return { row: rowIsHeader(map, table, 0), column: columnIsHeader(map, table, 0) };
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
  /** Turn the header row or header column on or off: of the open menu's table, or else the hovered one. */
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
  const move = useRef<Move | null>(null);
  // A drag just ended, so the click its release makes isn't one.
  const justDragged = useRef(false);
  const { dragging, getDragProps, finish } = useTableResize(view, hovered, drag, justDragged);
  const { moving, getMoveProps, finishMove } = useTableMove(view, hovered, move, justDragged);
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
      table ??= tableAtPoint(view, p.x, p.y);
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
    const win = view.dom.ownerDocument.defaultView;
    win?.addEventListener("pointermove", move, { passive: true });
    win?.addEventListener("scroll", update, { capture: true, passive: true });
    view.dom.addEventListener("keydown", key);
    return () => {
      win?.removeEventListener("pointermove", move);
      win?.removeEventListener("scroll", update, { capture: true });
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
      const pos = menuTable.current ? tablePos(view, menuTable.current) : -1;
      closeMenu(false);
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
  const header = useMemo(() => (table?.type.spec.tableRole === "table" ? headersOf(table) : null), [table]);

  return { hovered, header, menu, menuOpen: menu !== null, setMenuOpen, can, act, toggleHeader, append, dragging, getDragProps, moving, getMoveProps };
}
