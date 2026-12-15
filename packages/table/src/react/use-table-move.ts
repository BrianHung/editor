import { moveTableLine, type TableAxis } from "@editor-components/table";
import type { EditorView } from "prosemirror-view";
import { type RefObject, useCallback, useState } from "react";
import { tableLineLanding } from "#internal";
import { lineCell, lineIndex, type Move, moveTarget, type TableDragProps, type TableMove } from "./drag";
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
    // The line pressed, wherever another peer's edit has put it since.
    const from = pos >= 0 ? lineIndex(view, pos, m.axis, m.cell) : null;
    if (from === null) return;
    m.from = from;
    const table = view.state.doc.nodeAt(pos);
    const landing = (to: number) => (table ? (tableLineLanding(table, m.axis, m.from, to)?.at ?? null) : null);
    const wanted = moveTarget(m.table, m.axis, m.from, e.clientX, e.clientY, landing);
    // Where it can't go (before a header row), it stays where it is.
    const fits = wanted && pos >= 0 && (wanted.to === m.from || moveTableLine(pos, { axis: m.axis, index: m.from }, wanted.to)(view.state));
    const next = fits ? wanted : moveTarget(m.table, m.axis, m.from, m.x, m.y, landing);
    const over = next && lineCell(view, pos, m.axis, next.to);
    if (!next || !over) return;
    m.to = next.to;
    m.over = over;
    setTarget((prev) => (prev?.to === next.to ? prev : next));
  }, []);
  const end = useCallback((m: Move, commit: boolean, view: EditorView) => {
    const pos = tablePos(view, m.table);
    // Both lines found again: another peer may have added or taken lines since the pointer last moved.
    const from = pos >= 0 ? lineIndex(view, pos, m.axis, m.cell) : null;
    const to = pos >= 0 ? lineIndex(view, pos, m.axis, m.over) : null;
    if (commit && from !== null && to !== null) moveTableLine(pos, { axis: m.axis, index: from }, to)(view.state, view.dispatch);
    view.focus();
  }, []);
  const { active, propsFor, finish } = usePointerDrag(view, move, { follow, end });

  const getMoveProps = useCallback(
    (axis: TableAxis) =>
      propsFor((e, view) => {
        const table = hovered && tableElement(view, hovered.pos);
        const from = hovered?.[axis].index;
        const cell = hovered && from !== undefined && lineCell(view, hovered.pos, axis, from);
        if (!table || from === undefined || !cell) return null;
        setTarget(null);
        return { pointerId: e.pointerId, x: e.clientX, y: e.clientY, table, axis, from, cell, to: from, over: cell, moved: false };
      }),
    [hovered, propsFor],
  );

  return { moving: active ? target : null, getMoveProps, finishMove: finish };
}
