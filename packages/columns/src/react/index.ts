import { columns as columnLayout } from "@editor-components/columns";
import { columnWidthsOf, MIN_COLUMN_WIDTH } from "#internal";
import { useEditable, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isDOMElement } from "@editor-components/core";

/** The gap between two columns of a row: after column `index` of the row at `pos`. */
export interface ColumnGap {
  pos: number;
  index: number;
}

/** `target` if it is an element, or null. */
const elementOf = (target: unknown): Element | null => (isDOMElement(target) ? target : null);

/** The elements of the columns of the row at `pos`. */
function columnsOf(view: EditorView, pos: number): Element[] {
  const row = elementOf(view.nodeDOM(pos));
  return row ? [...row.children].filter((el) => el.getAttribute("data-node") === "column") : [];
}

/** The position of the row drawn as `row`, or -1 when it is gone. */
function rowPos(view: EditorView, row: Element): number {
  if (!row.isConnected) return -1;
  try {
    const pos = view.posAtDOM(row, 0) - 1;
    return view.state.doc.nodeAt(pos)?.type.name === "column_list" ? pos : -1;
  } catch {
    // posAtDOM throws for a node the view no longer draws, between a change and its redraw.
    return -1;
  }
}

/** The gap under a point, if the point is between two columns. */
function gapAt(view: EditorView, target: EventTarget | null, x: number): ColumnGap | null {
  const row = elementOf(target)?.closest("[data-node=column_list]");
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
      const row = view.isDestroyed ? null : elementOf(view.nodeDOM(gap.pos));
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

/**
 * The handle in the gap between two columns, which drags the share of the row between them,
 * previewing as it moves and storing one change when it ends.
 */
export function useColumnResize(): UseColumnResize {
  const view = useEditorView();
  const editable = useEditable();
  const { gap, setGap, resizing, setDragging, onMouseLeave } = useHoveredGap(view);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (view && gap && editable && event.button === 0) dragGap(view, gap, event, setDragging, setGap);
    },
    [view, gap, editable, setDragging, setGap],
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

/** The gap between columns under the pointer, followed while no handle is dragged, and the handle's own leaving it. */
function useHoveredGap(view: EditorView | null) {
  const [gap, setGap] = useState<ColumnGap | null>(null);
  const [resizing, setResizing] = useState(false);
  // Set while a handle is dragged, which keeps the gap where the drag started.
  const resizingRef = useRef(false);
  const setDragging = useCallback((on: boolean) => {
    resizingRef.current = on;
    setResizing(on);
  }, []);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const win = dom.ownerDocument.defaultView;
    let frame = 0;
    const move = (e: MouseEvent) => {
      if (e.buttons || !win) return;
      win.cancelAnimationFrame(frame);
      const { target, clientX } = e;
      frame = win.requestAnimationFrame(() => {
        if (view.isDestroyed || resizingRef.current) return;
        // Measured here, not in the updater, which React may call more than once.
        const next = gapAt(view, target, clientX);
        setGap((prev) => same(prev, next));
      });
    };
    const leave = (e: MouseEvent) => {
      win?.cancelAnimationFrame(frame);
      if (!elementOf(e.relatedTarget)?.closest("[data-slot=column-resize]") && !resizingRef.current) setGap(null);
    };
    dom.addEventListener("mousemove", move);
    dom.addEventListener("mouseleave", leave);
    return () => {
      win?.cancelAnimationFrame(frame);
      dom.removeEventListener("mousemove", move);
      dom.removeEventListener("mouseleave", leave);
    };
  }, [view]);
  const onMouseLeave = useCallback(
    (e: ReactMouseEvent<HTMLElement>) => {
      if (resizingRef.current || !view) return;
      // Back into the gap, the editor's own mousemove decides.
      const to = elementOf(e.relatedTarget);
      if (!(to && view.dom.contains(to))) setGap(null);
    },
    [view],
  );
  return { gap, setGap, resizing, setDragging, onMouseLeave };
}

/**
 * Drags the share of the row between the columns either side of `gap`, from the handle's
 * `pointerdown`: previewed at most once a frame, stored as one change on release.
 */
function dragGap(
  view: EditorView,
  gap: ColumnGap,
  event: ReactPointerEvent<HTMLElement>,
  setDragging: (on: boolean) => void,
  setGap: (gap: ColumnGap) => void,
) {
  const list = view.state.doc.nodeAt(gap.pos);
  const row = elementOf(view.nodeDOM(gap.pos));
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
  const win = view.dom.ownerDocument.defaultView;
  let widths = start;
  let frame = 0;
  setDragging(true);
  // At most once a frame, as the pointer can move many times in one. The row is found again each
  // time, as another peer's edit can move it.
  const preview = () => {
    frame = 0;
    const pos = rowPos(view, row);
    if (pos >= 0) columnLayout.previewWidths(widths, pos)(view.state, view.dispatch);
  };
  const move = (e: PointerEvent) => {
    const left = Math.min(pair - MIN_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, first + (free ? (e.clientX - x) / free : 0)));
    if (left === widths[index]) return;
    widths = start.map((w, i) => (i === index ? left : i === index + 1 ? pair - left : w));
    if (!frame && win) frame = win.requestAnimationFrame(preview);
    // The gap moves by the share it took, so the handle does.
    handle.style.translate = `${(left - first) * free}px 0`;
  };
  // Released, which stores the widths, or cancelled, or the capture lost (the handle went away),
  // which drop them: whichever comes first.
  const end = (e: PointerEvent) => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", end);
    handle.removeEventListener("pointercancel", end);
    handle.removeEventListener("lostpointercapture", end);
    if (frame) win?.cancelAnimationFrame(frame);
    handle.style.translate = "";
    setDragging(false);
    if (view.isDestroyed) return;
    const pos = rowPos(view, row);
    if (pos < 0) return;
    // The preview ends, and on release the widths are stored; a drag back to where it started
    // stores nothing, nor one to widths that round to the row's own.
    columnLayout.previewWidths(null, pos)(view.state, view.dispatch);
    if (e.type === "pointerup" && widths[index] !== first) columnLayout.setWidths(widths, pos)(view.state, view.dispatch);
    // Anchored again, where the gap now is.
    setGap({ pos, index });
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
  handle.addEventListener("lostpointercapture", end);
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
