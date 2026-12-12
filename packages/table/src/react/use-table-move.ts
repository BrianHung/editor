import { moveTableLine, type TableAxis } from "@editor-components/table";
import type { EditorView } from "prosemirror-view";
import { type RefObject, useCallback, useState } from "react";
import { tableLineLanding } from "#internal";
import { type Move, moveTarget, type TableDragProps, type TableMove } from "./drag";
import { type HoveredTable, tableElement, tablePos } from "./measure";
import { usePointerDrag } from "./use-pointer-drag";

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
 * never before a header, as one undo step; Escape drops the move.
 */
export function useTableMove(view: EditorView | null, hovered: HoveredTable | null, move: RefObject<Move | null>): TableLineMove {
  const [target, setTarget] = useState<TableMove | null>(null);
  const follow = useCallback((m: Move, e: { clientX: number; clientY: number }, view: EditorView) => {
    const pos = tablePos(view, m.table);
    const table = pos >= 0 ? view.state.doc.nodeAt(pos) : null;
    const landing = (to: number) => (table ? (tableLineLanding(table, m.axis, m.from, to)?.at ?? null) : null);
    const wanted = moveTarget(m.table, m.axis, m.from, e.clientX, e.clientY, landing);
    // Where it can't go (before a header row), it stays where it is.
    const fits = wanted && pos >= 0 && (wanted.to === m.from || moveTableLine(pos, { axis: m.axis, index: m.from }, wanted.to)(view.state));
    const next = fits ? wanted : moveTarget(m.table, m.axis, m.from, m.x, m.y, landing);
    if (!next) return;
    m.to = next.to;
    setTarget((prev) => (prev?.to === next.to ? prev : next));
  }, []);
  const end = useCallback((m: Move, commit: boolean, view: EditorView) => {
    const pos = tablePos(view, m.table);
    if (commit && pos >= 0) moveTableLine(pos, { axis: m.axis, index: m.from }, m.to)(view.state, view.dispatch);
    view.focus();
  }, []);
  const { active, propsFor, finish } = usePointerDrag(view, move, { follow, end });

  const getMoveProps = useCallback(
    (axis: TableAxis) =>
      propsFor((e, view) => {
        const table = hovered && tableElement(view, hovered.pos);
        if (!hovered || !table) return null;
        const from = hovered[axis].index;
        setTarget(null);
        return { pointerId: e.pointerId, x: e.clientX, y: e.clientY, table, axis, from, to: from, moved: false };
      }),
    [hovered, propsFor],
  );

  return { moving: active ? target : null, getMoveProps, finishMove: finish };
}
