import type { TableAxis } from "@editor-components/table";
import { DRAG_SLOP, type Lines, tablePos, tableResizePreviewOf } from "#internal";
import type { EditorView } from "prosemirror-view";
import {
  type DOMAttributes,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { mode } from "@editor-components/core";

/** What `getDragProps` gives a part to spread on itself: the pointer handlers a drag needs, in an element's props, so more can join them. */
export interface TableDragProps extends DOMAttributes<Element> {
  onPointerDown: (e: ReactPointerEvent<Element>) => void;
  onPointerMove: (e: ReactPointerEvent<Element>) => void;
  onPointerUp: (e: ReactPointerEvent<Element>) => void;
  onPointerCancel: (e: ReactPointerEvent<Element>) => void;
  onLostPointerCapture: (e: ReactPointerEvent<Element>) => void;
  onClickCapture: (e: ReactMouseEvent<Element>) => void;
}

/* What a drag on a table's controls is: a "+" bar adding lines, or a grip moving one. */

/** A drag on a "+" bar or the corner, from the press to the release. */
export interface Drag extends PointerDrag {
  /** The table's element, to find its node however the document around it changes. */
  table: HTMLTableElement;
  axes: readonly TableAxis[];
  /** How far the pointer goes per line. */
  step: Lines;
}

/** A grip's drag, from the press to the release. */
export interface Move extends PointerDrag {
  table: HTMLTableElement;
  axis: TableAxis;
  /** The index of the line pressed, and the first cell of it, which finds it again after another peer's edit. */
  from: number;
  cell: Element;
  /** The index of the line it goes beside, and the first cell of that. */
  to: number;
  over: Element;
}

/** Where a drag's table is now, and how many lines its preview adds (negative: removes). */
export function dragged(view: EditorView, d: Drag): { pos: number; added: Lines } | null {
  const pos = tablePos(view, d.table);
  if (pos < 0) return null;
  const preview = tableResizePreviewOf(view.state);
  return { pos, added: preview?.pos === pos ? { row: preview.row, column: preview.column } : { row: 0, column: 0 } };
}

/** A drag on one of a table's controls, from the press to the release. */
interface PointerDrag {
  pointerId: number;
  /** Where the press was. */
  x: number;
  y: number;
  /** Whether the pointer has gone past the slop, so the press is a drag rather than a click. */
  moved: boolean;
}

/** What a drag does at each stage, for `usePointerDrag`. */
interface DragStages<D extends PointerDrag> {
  /** The pointer moved, once past the slop. */
  follow: (drag: D, event: ReactPointerEvent<Element>, view: EditorView) => void;
  /** The drag ended, having moved: make what it shows, or with `commit` false drop it. */
  end: (drag: D, commit: boolean, view: EditorView) => void;
}

/** What `usePointerDrag` gives the hook of a kind of drag. */
interface PointerDragControls<D extends PointerDrag> {
  /** Whether a drag has moved and isn't over. */
  active: boolean;
  /** Props for a part a press on which starts the drag `start` makes, or none when it gives null. */
  propsFor: (start: (event: ReactPointerEvent<Element>, view: EditorView) => D | null) => TableDragProps;
  /** End the drag: make it, or with `commit` false drop it. */
  finish: (commit: boolean) => void;
}

/**
 * A drag on a table's controls: pointer capture, a slop before it is a drag, the release or a
 * cancel ending it, the click its release makes swallowed, and Escape dropping it. Only a mouse or
 * pen drags: touch scrolls the page, and a tap is still a click. `current` is `useTableControls`'
 * own, which its pointer tracking reads too.
 */
export function usePointerDrag<D extends PointerDrag>(
  view: EditorView | null,
  current: { current: D | null },
  { follow, end }: DragStages<D>,
): PointerDragControls<D> {
  const [active, setActive] = useState(false);
  // A drag just ended, so the click its release makes isn't one.
  const justDragged = useRef(false);

  const finish = useCallback(
    (commit: boolean) => {
      const drag = current.current;
      if (!drag) return;
      current.current = null;
      setActive(false);
      if (!drag.moved) return;
      justDragged.current = true;
      if (view && !view.isDestroyed) end(drag, commit, view);
    },
    [view, current, end],
  );

  const propsFor = useCallback(
    (start: (event: ReactPointerEvent<Element>, view: EditorView) => D | null): TableDragProps => {
      const ours = (e: ReactPointerEvent<Element>) => current.current?.pointerId === e.pointerId;
      return {
        onPointerDown: (e) => {
          justDragged.current = false;
          // The app's own handler runs first, and may take the press.
          if (e.defaultPrevented || e.button !== 0 || e.pointerType === "touch" || current.current || !view || !mode.isEditable(view.state)) return;
          const drag = start(e, view);
          if (!drag) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          current.current = drag;
        },
        onPointerMove: (e) => {
          const drag = current.current;
          if (!drag || !ours(e) || !view) return;
          if (!drag.moved) {
            if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_SLOP) return;
            drag.moved = true;
            setActive(true);
          }
          follow(drag, e, view);
        },
        onPointerUp: (e) => {
          if (ours(e)) finish(true);
        },
        onPointerCancel: (e) => {
          if (ours(e)) finish(false);
        },
        // After a release the drag is already over; lost any other way (the part went away), it's dropped.
        onLostPointerCapture: (e) => {
          if (ours(e)) finish(false);
        },
        onClickCapture: (e) => {
          if (!justDragged.current) return;
          justDragged.current = false;
          e.preventDefault();
          e.stopPropagation();
        },
      };
    },
    [view, current, follow, finish],
  );

  useEscapeDrops(view, active, finish);
  return { active, propsFor, finish };
}

/** While a drag is on, Escape drops it, before anything else hears the key. */
function useEscapeDrops(view: EditorView | null, active: boolean, finish: (commit: boolean) => void) {
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finish(false);
    };
    const win = view?.dom.ownerDocument.defaultView;
    win?.addEventListener("keydown", key, true);
    return () => win?.removeEventListener("keydown", key, true);
  }, [view, active, finish]);
}
