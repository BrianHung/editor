import { columnWidthsOf, MIN_COLUMN_WIDTH, setColumnWidths } from "@editor-components/columns";
import { useEditable, useEditorView, useExtension, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { columnComponents } from "./column";
import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

/** The gap between two columns of a row: after column `index` of the row at `pos`. */
export interface ColumnGap {
  pos: number;
  index: number;
}

/** `target` as an element of the view's window, or null. */
function elementOf(view: EditorView, target: unknown): Element | null {
  const window = view.dom.ownerDocument.defaultView;
  return window && target instanceof window.Element ? target : null;
}

/** The elements of the columns of the row at `pos`. */
function columnsOf(view: EditorView, pos: number): HTMLElement[] {
  const row = elementOf(view, view.nodeDOM(pos));
  const window = view.dom.ownerDocument.defaultView;
  if (!row || !window) return [];
  return [...row.children].filter((el): el is HTMLElement => el instanceof window.HTMLElement && el.getAttribute("data-node") === "column");
}

/** The position of the row drawn as `row`, or -1 when it is gone. */
function rowPos(view: EditorView, row: Element): number {
  if (!row.isConnected) return -1;
  try {
    const pos = view.posAtDOM(row, 0) - 1;
    return view.state.doc.nodeAt(pos)?.type.name === "column_list" ? pos : -1;
  } catch {
    return -1;
  }
}

/** The gap under a point, if the point is between two columns. */
function gapAt(view: EditorView, target: EventTarget | null, x: number): ColumnGap | null {
  const row = elementOf(view, target)?.closest("[data-node=column_list]");
  if (!row || !view.dom.contains(row)) return null;
  const pos = rowPos(view, row);
  if (pos < 0) return null;
  const columns = columnsOf(view, pos);
  const index = columns.findIndex((column, i) => {
    const next = columns[i + 1];
    return !!next && x >= column.getBoundingClientRect().right && x <= next.getBoundingClientRect().left;
  });
  return index < 0 ? null : { pos, index };
}

/** The gap's box: between the two columns, as tall as the row. */
function gapAnchor(view: EditorView, gap: ColumnGap): VirtualAnchor {
  return {
    getBoundingClientRect: () => {
      const row = view.isDestroyed ? null : elementOf(view, view.nodeDOM(gap.pos));
      const columns = row ? columnsOf(view, gap.pos) : [];
      const a = columns[gap.index]?.getBoundingClientRect();
      const b = columns[gap.index + 1]?.getBoundingClientRect();
      if (!row || !a || !b) return new DOMRect();
      const box = row.getBoundingClientRect();
      return new DOMRect(a.right, box.top, b.left - a.right, box.height);
    },
    contextElement: view.dom,
  };
}

/** Draw `width` (a share, or "" for the column's own) on a column. Not a change to the document. */
function showWidth(column: HTMLElement | undefined, width: string) {
  if (width) column?.style.setProperty("--editor-column-width", width);
  else column?.style.removeProperty("--editor-column-width");
}

/**
 * The handle that resizes two columns, shown while the pointer is in the gap between them. Put it
 * in a popover of your own, open while `open`, over `anchor` (the gap, as tall as the row), and
 * spread `handleProps` on it. Dragging it moves the share of the row between the two columns,
 * neither going under `MIN_COLUMN_WIDTH`. The widths are drawn as it moves, the handle moving with
 * the gap, and stored as one change when it ends. `resizing` is true meanwhile.
 *
 * The handle is for a pointer; it is hidden from screen readers, as columns' widths are layout.
 * While mounted it draws columns with a view that leaves the widths it draws alone.
 */
export function useColumnResize(): UseColumnResize {
  useExtension(columnComponents);
  const view = useEditorView();
  const editable = useEditable();
  const [gap, setGap] = useState<ColumnGap | null>(null);
  const [resizing, setResizing] = useState(false);
  const resizingRef = useRef(false);

  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const window = dom.ownerDocument.defaultView;
    let frame = 0;
    const move = (e: MouseEvent) => {
      if (e.buttons || !window) return;
      window.cancelAnimationFrame(frame);
      const { target, clientX } = e;
      frame = window.requestAnimationFrame(() => {
        if (!view.isDestroyed) setGap((prev) => (resizingRef.current ? prev : same(prev, gapAt(view, target, clientX))));
      });
    };
    const leave = (e: MouseEvent) => {
      window?.cancelAnimationFrame(frame);
      if (!elementOf(view, e.relatedTarget)?.closest("[data-slot=column-resize]") && !resizingRef.current) setGap(null);
    };
    dom.addEventListener("mousemove", move);
    dom.addEventListener("mouseleave", leave);
    return () => {
      window?.cancelAnimationFrame(frame);
      dom.removeEventListener("mousemove", move);
      dom.removeEventListener("mouseleave", leave);
    };
  }, [view]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!view || !gap || !editable || event.button !== 0) return;
      const list = view.state.doc.nodeAt(gap.pos);
      const row = elementOf(view, view.nodeDOM(gap.pos));
      const columns = columnsOf(view, gap.pos);
      if (list?.type.name !== "column_list" || !row || columns.length !== list.childCount) return;
      event.preventDefault();
      const handle = event.currentTarget;
      handle.setPointerCapture?.(event.pointerId);
      const start = columnWidthsOf(list);
      const { index } = gap;
      const first = start[index];
      const second = start[index + 1];
      if (first === undefined || second === undefined) return;
      // The row's width less its gaps: what the shares divide.
      const gaps = columns.slice(1).reduce((sum, col, i) => sum + col.getBoundingClientRect().left - (columns[i]?.getBoundingClientRect().right ?? 0), 0);
      const free = row.getBoundingClientRect().width - gaps;
      const pair = first + second;
      const x = event.clientX;
      let widths = start;
      const own = [index, index + 1].map((i) => columns[i]?.style.getPropertyValue("--editor-column-width") ?? "");
      resizingRef.current = true;
      setResizing(true);
      // Drawn in the DOM as the pointer moves, as prosemirror-tables' column resizing does; the
      // column's view (`ColumnView`, or `columnComponents` here) ignores changes to its style. The
      // row is found again each time, as another peer's edit can move it.
      const move = (e: PointerEvent) => {
        const pos = rowPos(view, row);
        if (pos < 0) return;
        const left = Math.min(pair - MIN_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, first + (free ? (e.clientX - x) / free : 0)));
        widths = start.map((w, i) => (i === index ? left : i === index + 1 ? pair - left : w));
        const shown = columnsOf(view, pos);
        showWidth(shown[index], String(left));
        showWidth(shown[index + 1], String(pair - left));
        // The gap moves by the share it took, so the handle does.
        handle.style.translate = `${(left - first) * free}px 0`;
      };
      // Released, cancelled, or the capture lost (the handle went away): whichever comes first.
      const end = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", end);
        handle.removeEventListener("pointercancel", end);
        handle.removeEventListener("lostpointercapture", end);
        handle.style.translate = "";
        resizingRef.current = false;
        setResizing(false);
        if (view.isDestroyed) return;
        const pos = rowPos(view, row);
        if (pos < 0) return;
        const shown = columnsOf(view, pos);
        own.forEach((width, i) => {
          showWidth(shown[index + i], width);
        });
        if (widths !== start) setColumnWidths(widths, pos)(view.state, view.dispatch);
        // Anchored again, where the gap now is.
        setGap({ pos, index });
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
      handle.addEventListener("lostpointercapture", end);
    },
    [view, gap, editable],
  );

  const onMouseLeave = useCallback(
    (e: ReactMouseEvent<HTMLElement>) => {
      if (resizingRef.current || !view) return;
      // Back into the gap, the editor's own mousemove decides.
      const to = elementOf(view, e.relatedTarget);
      if (!(to && view.dom.contains(to))) setGap(null);
    },
    [view],
  );

  const anchor = useMemo(() => (view && gap ? gapAnchor(view, gap) : null), [view, gap]);

  return {
    open: !!view && editable && gap !== null,
    gap,
    anchor,
    resizing,
    handleProps: {
      "data-slot": "column-resize" as const,
      "data-resizing": resizing ? "" : undefined,
      "aria-hidden": true as const,
      onPointerDown,
      onMouseLeave,
    },
  };
}

const same = (a: ColumnGap | null, b: ColumnGap | null) => (a && b && a.pos === b.pos && a.index === b.index ? a : b);

/** What `useColumnResize` returns. */
export interface UseColumnResize {
  /** Whether to show the handle: the pointer is in a gap, or the handle is dragged. */
  open: boolean;
  /** The gap the handle is for. */
  gap: ColumnGap | null;
  /** The gap's box, to position the handle over. */
  anchor: VirtualAnchor | null;
  resizing: boolean;
  /** Spread on the handle. */
  handleProps: {
    "data-slot": "column-resize";
    "data-resizing": "" | undefined;
    "aria-hidden": true;
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
    onMouseLeave: (e: ReactMouseEvent<HTMLElement>) => void;
  };
}
