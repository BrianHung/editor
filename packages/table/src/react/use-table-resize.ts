import { previewTableResize, resizeTable, type TableAxis } from "@editor-components/table";
import type { EditorView } from "prosemirror-view";
import { type RefObject, useCallback, useState } from "react";
import { COLUMN_STEP, type Drag, dragged, dragLineCount, type Lines, ROW_STEP, type TableDragProps } from "./drag";
import { type HoveredTable, rowsOf, tableElement, tablePos } from "./measure";
import { usePointerDrag } from "./use-pointer-drag";

/** What `useTableResize` gives `useTableControls`. */
export interface TableResize {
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
  if (pos >= 0) previewTableResize(pos, target)(view.state, view.dispatch);
}

/**
 * Dragging a "+" bar or the corner to add or remove lines: a preview in this editor alone while it
 * runs, made on release as one transaction and one undo step; Escape drops it.
 */
export function useTableResize(
  view: EditorView | null,
  hovered: HoveredTable | null,
  drag: RefObject<Drag | null>,
  justDragged: RefObject<boolean>,
): TableResize {
  const [axes, setAxes] = useState<readonly TableAxis[]>([]);
  const follow = useCallback((d: Drag, e: { clientX: number; clientY: number }, view: EditorView) => {
    const target = { row: 0, column: 0 };
    for (const axis of d.axes) target[axis] = dragLineCount(axis === "row" ? e.clientY - d.y : e.clientX - d.x, d.step[axis]);
    preview(view, d, target);
  }, []);
  const end = useCallback((d: Drag, commit: boolean, view: EditorView) => {
    const at = dragged(view, d);
    // Making the change ends the preview in the same transaction; with nothing to make, it just ends.
    if (!(commit && at && resizeTable(at.pos, at.added)(view.state, view.dispatch))) preview(view, d, null);
  }, []);
  const { active, propsFor, finish } = usePointerDrag(view, drag, justDragged, { follow, end });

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
