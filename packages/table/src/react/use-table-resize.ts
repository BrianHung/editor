import { previewTableResize, resizeTable, type TableAxis } from "@editor-components/table";
import type { EditorView } from "prosemirror-view";
import { type RefObject, useCallback, useEffect, useState } from "react";
import { COLUMN_STEP, DRAG_SLOP, type Drag, dragged, dragLineCount, type Lines, ROW_STEP, type TableDragProps } from "./drag";
import { type HoveredTable, rowsOf, tableElement, tablePos } from "./measure";

/** What `useTableResize` gives `useTableControls`. */
export interface TableResize {
  /** Which lines the drag is adding or removing, while one is. */
  dragging: readonly TableAxis[] | null;
  getDragProps: (axes: readonly TableAxis[]) => TableDragProps;
  /** End the drag: make what it previewed, or with `commit` false drop it. */
  finish: (commit: boolean) => void;
}

/**
 * Dragging a "+" bar or the corner to add or remove lines: a preview in this editor alone while it
 * runs, made on release as one transaction and one undo step; Escape drops it. `drag` and
 * `justDragged` are `useTableControls`' own, which its pointer tracking and the grips read too.
 */
export function useTableResize(
  view: EditorView | null,
  hovered: HoveredTable | null,
  drag: RefObject<Drag | null>,
  justDragged: RefObject<boolean>,
): TableResize {
  const [dragging, setDragging] = useState<readonly TableAxis[] | null>(null);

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
    [view, drag, justDragged, preview],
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
    [view, hovered, drag, justDragged, preview, finish],
  );

  // Escape drops the preview.
  useEffect(() => {
    if (!dragging) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finish(false);
    };
    const win = view?.dom.ownerDocument.defaultView;
    win?.addEventListener("keydown", key, true);
    return () => win?.removeEventListener("keydown", key, true);
  }, [view, dragging, finish]);

  return { dragging, getDragProps, finish };
}
