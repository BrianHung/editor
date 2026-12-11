import { columnWidthsOf, MIN_COLUMN_WIDTH, previewColumnWidths, setColumnWidths } from "@editor-components/columns";
import { useEditable, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

/** The pointer moving onto the handle (`[data-slot=column-resize]`) from the gap keeps it. */
const inHandle = (target: EventTarget | null) => target instanceof Element && !!target.closest("[data-slot=column-resize]");

/** The gap between two columns of a row: after column `index` of the row at `pos`. */
export interface ColumnGap {
  pos: number;
  index: number;
}

function columnsOf(view: EditorView, pos: number): HTMLElement[] {
  const dom = view.nodeDOM(pos);
  return dom instanceof HTMLElement
    ? [...dom.children].filter((el) => el instanceof HTMLElement).filter((el) => el.getAttribute("data-node") === "column")
    : [];
}

/** The gap under a point, if the point is between two columns. */
function gapAt(view: EditorView, target: EventTarget | null, x: number): ColumnGap | null {
  const row = target instanceof Element ? target.closest("[data-node=column_list]") : null;
  if (!row || !view.dom.contains(row)) return null;
  let pos: number;
  try {
    pos = view.posAtDOM(row, 0) - 1;
  } catch {
    return null;
  }
  if (view.state.doc.nodeAt(pos)?.type.name !== "column_list") return null;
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
      if (view.isDestroyed) return new DOMRect();
      const row = view.nodeDOM(gap.pos);
      const columns = columnsOf(view, gap.pos);
      const a = columns[gap.index]?.getBoundingClientRect();
      const b = columns[gap.index + 1]?.getBoundingClientRect();
      if (!(row instanceof HTMLElement) || !a || !b) return new DOMRect();
      const box = row.getBoundingClientRect();
      return new DOMRect(a.right, box.top, b.left - a.right, box.height);
    },
    contextElement: view.dom,
  };
}

/**
 * The handle that resizes two columns, shown while the pointer is in the gap between them. Put it
 * in a popover of your own, open while `open`, over `anchor` (the gap, as tall as the row), and
 * spread `handleProps` on it. Dragging it moves the share of the row between the two columns,
 * neither going under `MIN_COLUMN_WIDTH`; the widths show as it moves and are stored, as one
 * change, when it ends. `resizing` is true meanwhile.
 *
 * The handle is for a pointer; it is hidden from screen readers, as columns' widths are layout.
 */
export function useColumnResize(): UseColumnResize {
  const view = useEditorView();
  const editable = useEditable();
  const [gap, setGap] = useState<ColumnGap | null>(null);
  const [resizing, setResizing] = useState(false);
  const resizingRef = useRef(false);
  // A new anchor while resizing, so the handle follows the gap as it moves.
  const [moves, setMoves] = useState(0);

  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    let frame = 0;
    const move = (e: MouseEvent) => {
      if (e.buttons) return;
      cancelAnimationFrame(frame);
      const { target, clientX } = e;
      frame = requestAnimationFrame(() => {
        if (!view.isDestroyed) setGap((prev) => (resizingRef.current ? prev : same(prev, gapAt(view, target, clientX))));
      });
    };
    const leave = (e: MouseEvent) => {
      cancelAnimationFrame(frame);
      if (!inHandle(e.relatedTarget) && !resizingRef.current) setGap(null);
    };
    dom.addEventListener("mousemove", move);
    dom.addEventListener("mouseleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      dom.removeEventListener("mousemove", move);
      dom.removeEventListener("mouseleave", leave);
    };
  }, [view]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!view || !gap || !editable || event.button !== 0) return;
      const list = view.state.doc.nodeAt(gap.pos);
      const columns = columnsOf(view, gap.pos);
      const row = view.nodeDOM(gap.pos);
      if (list?.type.name !== "column_list" || !(row instanceof HTMLElement) || columns.length !== list.childCount) return;
      event.preventDefault();
      const handle = event.currentTarget;
      handle.setPointerCapture?.(event.pointerId);
      const start = columnWidthsOf(list);
      // The row's width less its gaps: what the shares divide.
      const gaps = columns.slice(1).reduce((sum, col, i) => sum + col.getBoundingClientRect().left - (columns[i]?.getBoundingClientRect().right ?? 0), 0);
      const free = row.getBoundingClientRect().width - gaps;
      const { index } = gap;
      const first = start[index];
      const second = start[index + 1];
      if (first === undefined || second === undefined) return;
      // Where the row is now: edits elsewhere (a collaborator's) move it while the handle is dragged.
      const rowPos = () => {
        if (!row.isConnected) return -1;
        try {
          const at = view.posAtDOM(row, 0) - 1;
          return view.state.doc.nodeAt(at)?.type.name === "column_list" ? at : -1;
        } catch {
          return -1;
        }
      };
      const pair = first + second;
      const x = event.clientX;
      let widths = start;
      resizingRef.current = true;
      setResizing(true);
      const move = (e: PointerEvent) => {
        const left = Math.min(pair - MIN_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, first + (free ? (e.clientX - x) / free : 0)));
        const pos = rowPos();
        if (pos < 0) return;
        widths = start.map((w, i) => (i === index ? left : i === index + 1 ? pair - left : w));
        view.dispatch(previewColumnWidths(view.state.tr, pos, widths));
        setMoves((n) => n + 1);
      };
      // Released, cancelled, or the capture lost (the handle went away): whichever comes first.
      const end = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", end);
        handle.removeEventListener("pointercancel", end);
        handle.removeEventListener("lostpointercapture", end);
        resizingRef.current = false;
        setResizing(false);
        if (view.isDestroyed) return;
        view.dispatch(previewColumnWidths(view.state.tr, 0, null));
        const pos = rowPos();
        if (widths !== start && pos >= 0) setColumnWidths(widths, pos)(view.state, view.dispatch);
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
      if (resizingRef.current) return;
      const to = e.relatedTarget;
      // Back into the gap, the editor's own mousemove decides.
      if (!(to instanceof Node && view?.dom.contains(to))) setGap(null);
    },
    [view],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: `moves` re-anchors the handle while it is dragged.
  const anchor = useMemo(() => (view && gap ? gapAnchor(view, gap) : null), [view, gap, moves]);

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
  /** The gap's box, a new object as it moves, to position the handle over. */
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
