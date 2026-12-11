import { moveTableLine, type TableAxis } from "@editor-components/table";
import type { EditorView } from "prosemirror-view";
import { type RefObject, useCallback, useEffect, useState } from "react";
import { DRAG_SLOP, type Move, moveTarget, type TableDragProps, type TableMove } from "./drag";
import { type HoveredTable, tableElement, tablePos } from "./measure";

/** What `useTableMove` gives `useTableControls`. */
export interface TableLineMove {
  /** The row or column on its way, once the pointer has moved it. */
  moving: TableMove | null;
  getMoveProps: (axis: TableAxis) => TableDragProps;
  /** End the move: put the line where it was dropped, or with `commit` false leave it. */
  finishMove: (commit: boolean) => void;
}

/**
 * Dragging a grip to move its row or column, as Notion's do: the line goes where it is dropped,
 * never before a header, as one undo step; Escape drops the move. `move` and `justDragged` are
 * `useTableControls`' own, which its pointer tracking and the "+" bars read too.
 */
export function useTableMove(
  view: EditorView | null,
  hovered: HoveredTable | null,
  move: RefObject<Move | null>,
  justDragged: RefObject<boolean>,
): TableLineMove {
  const [moving, setMoving] = useState<TableMove | null>(null);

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
    [view, move, justDragged],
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
    [view, hovered, move, justDragged, finishMove],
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
    const win = view?.dom.ownerDocument.defaultView;
    win?.addEventListener("keydown", key, true);
    return () => win?.removeEventListener("keydown", key, true);
  }, [view, moving, finishMove]);

  return { moving, getMoveProps, finishMove };
}
