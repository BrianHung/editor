import { autoUpdate, flip, offset, shift, size, useFloating } from "@floating-ui/react-dom";
import type { EditorView } from "prosemirror-view";
import { type CSSProperties, useLayoutEffect, useRef } from "react";

/** The screen box of a document range, or null where the view has no layout (tests, hidden). */
export function rectOf(view: EditorView, from: number, to = from): DOMRect | null {
  try {
    const a = view.coordsAtPos(from);
    const b = to === from ? a : view.coordsAtPos(to, -1);
    const left = Math.min(a.left, b.left);
    const top = Math.min(a.top, b.top);
    return new DOMRect(left, top, Math.max(a.right, b.right) - left, Math.max(a.bottom, b.bottom) - top);
  } catch {
    return null;
  }
}

/**
 * Floating UI at a range of the document: a menu under the `/`, a toolbar over the selection. Sets
 * `--available-height` and `--available-width` on the floating element for its own max sizes.
 * `gap` is the space between the range and the floating element.
 */
export function useFloatingAt(
  rect: () => DOMRect | null,
  open: boolean,
  placement: "bottom-start" | "top" = "bottom-start",
  at: unknown = undefined,
  gap = placement === "top" ? 8 : 4,
) {
  const floating = useFloating({
    open,
    placement,
    strategy: "fixed",
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(gap),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ availableHeight, availableWidth, elements }) {
          elements.floating.style.setProperty("--available-height", `${availableHeight}px`);
          elements.floating.style.setProperty("--available-width", `${availableWidth}px`);
        },
      }),
    ],
  });
  const { setReference } = floating.refs;
  const { update } = floating;
  // The reference is a box in the text, measured again each time Floating UI asks (scrolling,
  // resizing), and when `at`, where it is in the document, changes.
  const measure = useRef(rect);
  measure.current = rect;
  useLayoutEffect(() => {
    if (open) setReference({ getBoundingClientRect: () => measure.current() ?? new DOMRect() });
  }, [open, setReference]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `at` is what moves the reference.
  useLayoutEffect(() => {
    if (open) update();
  }, [open, update, at]);
  // Invisible until placed, so it never shows a frame at the corner of the window. Not
  // `visibility: hidden`: what's inside must take focus as it mounts (an input focused on open).
  const style: CSSProperties = {
    position: floating.strategy,
    top: floating.y ?? 0,
    left: floating.x ?? 0,
    ...(floating.isPositioned ? {} : { opacity: 0, pointerEvents: "none" }),
  };
  return { ref: floating.refs.setFloating, style, side: floating.placement.split("-")[0], update };
}
