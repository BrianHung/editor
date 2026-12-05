import { useEditorState, useEditorView, useFloatingAt } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import {
  type ComponentPropsWithoutRef,
  createContext,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { appendTableLine, selectTableLine, type TableAxis, type TableLine, type TableLineAction, tableLineAction } from "@editor-components/table";

/** How far outside a table the pointer still counts as on it: room for its grips and "+" bars. */
const REACH = { left: 16, top: 16, right: 28, bottom: 28 };

/** The table under the pointer, and its row and column nearest it, as measured on screen. */
export interface HoveredTable {
  /** The table's position in the document. */
  pos: number;
  rect: DOMRect;
  row: { index: number; count: number; rect: DOMRect };
  column: { index: number; count: number; rect: DOMRect };
}

/** The table under a point (or just beside it), and the row and column nearest it. */
function measure(view: EditorView, x: number, y: number): HoveredTable | null {
  for (const table of view.dom.querySelectorAll("table")) {
    const rect = table.getBoundingClientRect();
    if (x < rect.left - REACH.left || x > rect.right + REACH.right || y < rect.top - REACH.top || y > rect.bottom + REACH.bottom) continue;
    const rows = [...table.rows];
    const cells = rows[0] ? [...rows[0].cells] : [];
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
    const $inside = view.state.doc.resolve(view.posAtDOM(cells[0]!, 0));
    let pos = -1;
    for (let d = $inside.depth; d > 0; d--) if ($inside.node(d).type.spec.tableRole === "table") pos = $inside.before(d);
    if (pos < 0) return null;
    return {
      pos,
      rect,
      row: { index: row, count: rows.length, rect: rowRects[row]! },
      column: { index: column, count: cells.length, rect: cellRects[column]! },
    };
  }
  return null;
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
    sameRect(a.row.rect, b.row.rect) &&
    sameRect(a.column.rect, b.column.rect)
  );
}

/** A row's or column's menu, open: which line of which table, and the grip it hangs from. */
export interface OpenTableMenu {
  pos: number;
  line: TableLine;
  /** How many lines of this axis the table has: the only one can't be deleted. */
  count: number;
  anchor: DOMRect;
}

/** The hovered table and its open menu, and what can be done to them; what `TableControls`' parts are built from. */
export interface UseTableControls {
  hovered: HoveredTable | null;
  menu: OpenTableMenu | null;
  /** Select a line and open its menu. */
  openMenu: (pos: number, line: TableLine, count: number, anchor: DOMRect) => void;
  closeMenu: () => void;
  /** Run an action on the open menu's line, close the menu, and give the text its focus back. */
  act: (action: TableLineAction) => void;
  /** Add a row under the hovered table, or a column at its right. */
  append: (axis: TableAxis) => void;
}

/**
 * Tracks the table under the pointer in the nearest `<Editor.Root>`. Touch doesn't hover, so they
 * show only for a mouse or pen; typing hides them until the pointer moves again.
 */
export function useTableControls(): UseTableControls {
  const view = useEditorView();
  const doc = useEditorState((state) => state.doc);
  const [hovered, setHoveredState] = useState<HoveredTable | null>(null);
  const setHovered = useCallback((next: HoveredTable | null) => setHoveredState((prev) => (same(prev, next) ? prev : next)), []);
  const [menu, setMenu] = useState<OpenTableMenu | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // While a menu is open its grip stays put (the menu hangs from it). A ref, so a measure right
  // after an action already sees the menu closed.
  const menuOpen = useRef(false);

  useEffect(() => {
    if (!view) return;
    const update = () => {
      if (menuOpen.current) return;
      const p = pointer.current;
      setHovered(p ? measure(view, p.x, p.y) : null);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pointer.current = { x: e.clientX, y: e.clientY };
      update();
    };
    const key = () => {
      pointer.current = null;
      if (!menuOpen.current) setHovered(null);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", update, { capture: true, passive: true });
    view.dom.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", update, { capture: true });
      view.dom.removeEventListener("keydown", key);
    };
  }, [view, setHovered]);

  // After a change the table may have grown or moved: measure it again under the pointer.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `doc` is what moves the tables.
  useLayoutEffect(() => {
    const p = pointer.current;
    if (view && p && !menuOpen.current) setHovered(measure(view, p.x, p.y));
  }, [view, doc, setHovered]);

  const closeMenu = useCallback(() => {
    menuOpen.current = false;
    setMenu(null);
  }, []);
  const openMenu = useCallback(
    (pos: number, line: TableLine, count: number, anchor: DOMRect) => {
      if (!view || !selectTableLine(pos, line)(view.state, view.dispatch)) return;
      menuOpen.current = true;
      setMenu({ pos, line, count, anchor });
    },
    [view],
  );
  const act = useCallback(
    (action: TableLineAction) => {
      if (!view || !menu) return;
      closeMenu();
      tableLineAction(menu.pos, menu.line, action)(view.state, view.dispatch);
      view.focus();
    },
    [view, menu, closeMenu],
  );
  const append = useCallback(
    (axis: TableAxis) => {
      if (view && hovered) appendTableLine(hovered.pos, axis)(view.state, view.dispatch);
    },
    [view, hovered],
  );
  return { hovered, menu, openMenu, closeMenu, act, append };
}

const Context = createContext<UseTableControls | null>(null);

function useControls(part: string) {
  const context = useContext(Context);
  if (!context) throw new Error(`<TableControls.${part}> must be inside <TableControls.Root>.`);
  return context;
}

/**
 * Controls over the editor's tables: a grip on the hovered row's left edge and the hovered column's
 * top edge, which selects the line and opens its menu, and "+" bars under and beside the table. Put
 * `Grip`, `Add` and `Menu` inside; they are drawn over the page, in `document.body`.
 */
export function Root({ children }: { children?: ReactNode }) {
  const controls = useTableControls();
  return <Context.Provider value={controls}>{createPortal(children, document.body)}</Context.Provider>;
}

const fixed = (style: CSSProperties): CSSProperties => ({ position: "fixed", ...style });

/** The grip of the hovered row (axis "row", on the table's left edge) or column (axis "column", on its top edge). */
export function Grip({ axis, style, onClick, ...props }: { axis: TableAxis } & ComponentPropsWithoutRef<"button">) {
  const { hovered: h, menu, openMenu } = useControls("Grip");
  if (!h) return null;
  const line = axis === "row" ? h.row : h.column;
  const at =
    axis === "row" ? { left: h.rect.left, top: line.rect.top + line.rect.height / 2 } : { left: line.rect.left + line.rect.width / 2, top: h.rect.top };
  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={menu?.line.axis === axis}
      aria-label={`${axis === "row" ? "Row" : "Column"} ${line.index + 1} options`}
      {...props}
      data-slot="table-grip"
      data-axis={axis}
      data-active={menu?.line.axis === axis ? "" : undefined}
      // Centred on the edge: the part's own size decides how far it sits outside the table.
      style={fixed({ ...at, transform: "translate(-50%, -50%)", ...style })}
      // Clicking keeps the text's focus, so the line it selects shows as selected.
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) openMenu(h.pos, { axis, index: line.index }, line.count, e.currentTarget.getBoundingClientRect());
      }}
    />
  );
}

/** The "+" bar under the hovered table (axis "row") or at its right (axis "column"), adding a line there. */
export function Add({ axis, style, onClick, ...props }: { axis: TableAxis } & ComponentPropsWithoutRef<"button">) {
  const { hovered: h, append } = useControls("Add");
  if (!h) return null;
  const { rect } = h;
  const place = axis === "row" ? { left: rect.left, top: rect.bottom, width: rect.width } : { left: rect.right, top: rect.top, height: rect.height };
  return (
    <button
      type="button"
      aria-label={axis === "row" ? "Add a row" : "Add a column"}
      {...props}
      data-slot="table-add"
      data-axis={axis}
      style={fixed({ ...place, ...style })}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) append(axis);
      }}
    />
  );
}

const MenuContext = createContext<{ axis: TableAxis; canDelete: boolean } | null>(null);

/**
 * The open line's menu, hanging from its grip. Arrow keys move between items, Escape closes it, and
 * clicking outside closes it. `data-axis` says whose it is, for "Insert above" or "Insert left".
 */
export function Menu({ style, onKeyDown, children, ...props }: ComponentPropsWithoutRef<"div">) {
  const { menu, closeMenu } = useControls("Menu");
  const view = useEditorView();
  const ref = useRef<HTMLDivElement | null>(null);
  const floating = useFloatingAt(() => menu?.anchor ?? null, !!menu, "bottom-start", menu);
  useEffect(() => {
    if (!menu) return;
    ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const outside = (e: PointerEvent) => {
      if (!(e.target instanceof Node && ref.current?.contains(e.target))) closeMenu();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [menu, closeMenu]);
  if (!menu) return null;
  const keyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]:not([disabled])")];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => items[(i + items.length) % items.length]?.focus();
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Escape" || e.key === "Tab") {
      closeMenu();
      view?.focus();
    } else return;
    e.preventDefault();
  };
  return (
    <MenuContext.Provider value={{ axis: menu.line.axis, canDelete: menu.count > 1 }}>
      <div
        role="menu"
        aria-label={`${menu.line.axis === "row" ? "Row" : "Column"} ${menu.line.index + 1}`}
        {...props}
        ref={(el) => {
          ref.current = el;
          floating.ref(el);
        }}
        data-slot="table-menu"
        data-axis={menu.line.axis}
        data-side={floating.side}
        style={{ ...floating.style, ...style }}
        onKeyDown={keyDown}
      >
        {children}
      </div>
    </MenuContext.Provider>
  );
}

/**
 * An action in the menu. "delete" renders nothing for a table's only row or column: delete the table
 * instead. Read the axis with `useTableMenu()` to label "before" as "Insert above" or "Insert left".
 */
export function MenuItem({ action, onClick, ...props }: { action: TableLineAction } & ComponentPropsWithoutRef<"button">) {
  const { act } = useControls("MenuItem");
  const menu = useContext(MenuContext);
  if (action === "delete" && !menu?.canDelete) return null;
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      {...props}
      data-slot="table-menu-item"
      data-action={action}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) act(action);
      }}
    />
  );
}

/** The open menu's axis, and whether its line can be deleted. */
export function useTableMenu() {
  const menu = useContext(MenuContext);
  if (!menu) throw new Error("useTableMenu must be inside <TableControls.Menu>.");
  return menu;
}
