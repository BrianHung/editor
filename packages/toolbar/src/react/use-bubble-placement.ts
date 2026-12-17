import { isDOMElement } from "@editor-components/core/internal";
import { scrollerOf } from "@editor-components/extensions/scroller";
import { useEditorView, useIsomorphicLayoutEffect, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type RefCallback, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { UseBubbleMenu } from "./use-bubble-menu";

/**
 * Where a toolbar over the selected text goes: `"above"` the selection; `"after"` it, under its last
 * line from where it ends; or `"beside"` the text column, level with the selection, while what the
 * text scrolls in has room for it there, and after the selection where it hasn't.
 */
export type BubblePlacement = "above" | "after" | "beside";

/** Options for `useBubblePlacement`. */
export interface UseBubblePlacementOptions {
  /** Where it goes. Default `"after"`. */
  placement?: BubblePlacement | undefined;
  /** How far from the selection, the column or the dock, in px. Default 8 above or docked, 16 after or beside. */
  offset?: number | undefined;
  /**
   * The media query under which it docks at the foot of what shows above the keyboard, where a
   * thumb reaches it and it covers no text. Default `"(max-width: 639px)"`, a phone; null never docks.
   */
  dock?: string | null | undefined;
}

/** What `useBubblePlacement` returns: the positioner's props, as Base UI's and Floating UI's take them. */
export interface BubblePlacementResult {
  /** What it is placed against: the selection, its end, the column's end level with it, or the dock. */
  anchor: VirtualAnchor | null;
  side: "top" | "bottom" | "right";
  align: "start" | "center";
  sideOffset: number;
  /**
   * What it stays inside: above the selection or beside the column, what the text scrolls in, so it
   * flips under the selection rather than cover a panel's header. After the selection it may open
   * past it, as a page's menus do; docked, it is on screen.
   */
  collisionBoundary: Element | undefined;
  /** Whether it hides once the selection scrolls out of sight: above it or beside the column, but not after it or docked, where it is what is scrolled to. */
  hidesWithAnchor: boolean;
  /** For the popup, which it measures: beside the column it goes only where its width fits. */
  ref: RefCallback<HTMLElement>;
}

const PHONE = "(max-width: 639px)";

/** Whether `query` matches in the editor's window, kept as it changes; false on the server and for null. */
function useMatches(view: EditorView | null, query: string | null): boolean {
  const win = view?.dom.ownerDocument.defaultView ?? null;
  return useSyncExternalStore(
    useCallback(
      (changed) => {
        const list = query && win?.matchMedia(query);
        if (!list) return () => {};
        list.addEventListener("change", changed);
        return () => list.removeEventListener("change", changed);
      },
      [win, query],
    ),
    () => !!query && !!win?.matchMedia(query).matches,
    () => false,
  );
}

/** The foot of the editor's visual viewport, as an anchor that changes as the keyboard moves it; null when not `docked`. */
function useDock(view: EditorView | null, docked: boolean): VirtualAnchor | null {
  const win = view?.dom.ownerDocument.defaultView ?? null;
  // The keyboard coming up resizes the visual viewport, not the window: a new anchor repositions it.
  const [moved, setMoved] = useState(0);
  useEffect(() => {
    const viewport = win?.visualViewport;
    if (!docked || !viewport) return;
    const move = () => setMoved((n) => n + 1);
    viewport.addEventListener("resize", move);
    viewport.addEventListener("scroll", move);
    return () => {
      viewport.removeEventListener("resize", move);
      viewport.removeEventListener("scroll", move);
    };
  }, [win, docked]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new anchor each time the viewport moves, so the toolbar is placed again.
  return useMemo(() => {
    if (!docked || !win) return null;
    return {
      getBoundingClientRect: () => {
        const viewport = win.visualViewport;
        if (!viewport) return new DOMRect(0, win.innerHeight, win.innerWidth, 0);
        return new DOMRect(viewport.offsetLeft, viewport.offsetTop + viewport.height, viewport.width, 0);
      },
    };
  }, [win, docked, moved]);
}

/** Where the text column ends: the right of the top-level block the selection starts in. */
function columnEnd(view: EditorView): number {
  const { $from } = view.state.selection;
  const block = $from.depth ? view.nodeDOM($from.before(1)) : null;
  return (isDOMElement(block) ? block : view.dom).getBoundingClientRect().right;
}

/** Whether `width` fits between the column's end and the right of what the text scrolls in, `gap` apart. */
function fitsBeside(view: EditorView, width: number, gap: number): boolean {
  const right = scrollerOf(view.dom)?.getBoundingClientRect().right ?? view.dom.ownerDocument.documentElement.clientWidth;
  return right - columnEnd(view) >= gap + width;
}

/**
 * Where a toolbar over the selected text goes, for `useBubbleMenu`'s `menu`: above or after the
 * selection, or beside the text column while it fits there, and docked above the keyboard on a phone.
 * The geometry is the editor's own document's, so it works in a frame, and beside the column it
 * fits again whenever the popup's width changes (a field swapped in for its buttons) or what the
 * text scrolls in is resized.
 *
 * ```tsx
 * const menu = useBubbleMenu();
 * const { ref, hidesWithAnchor, ...position } = useBubblePlacement(menu, { placement: "beside" });
 * <Popover.Positioner {...position}><Popover.Popup {...menu.popupProps} ref={useMergedRef(menu.popupProps.ref, ref)}>…
 * ```
 */
export function useBubblePlacement(
  { open, anchor, endAnchor }: Pick<UseBubbleMenu, "open" | "anchor" | "endAnchor">,
  { placement = "after", offset, dock = PHONE }: UseBubblePlacementOptions = {},
): BubblePlacementResult {
  const view = useEditorView();
  const docked = useMatches(view, dock);
  const dockAnchor = useDock(view, docked);
  const gap = offset ?? (placement === "above" || docked ? 8 : 16);

  const [popup, setPopup] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useIsomorphicLayoutEffect(() => {
    if (!popup) return;
    setWidth(popup.offsetWidth);
    const ResizeObserver = popup.ownerDocument.defaultView?.ResizeObserver;
    if (!ResizeObserver) return;
    const observer = new ResizeObserver(() => setWidth(popup.offsetWidth));
    observer.observe(popup);
    return () => observer.disconnect();
  }, [popup]);

  const besideWanted = placement === "beside" && open && !docked;
  // Measured by the effect below and cleared by its cleanup, so an answer never outlives the
  // selection, width and room it was measured for.
  const [fits, setFits] = useState(false);
  useIsomorphicLayoutEffect(() => {
    // Again for each selection: it may start in a block whose column ends elsewhere.
    if (!besideWanted || !view || !anchor || !width) return;
    const measure = () => setFits(fitsBeside(view, width, gap));
    measure();
    const ResizeObserver = view.dom.ownerDocument.defaultView?.ResizeObserver;
    const observer = ResizeObserver && new ResizeObserver(measure);
    observer?.observe(scrollerOf(view.dom) ?? view.dom.ownerDocument.documentElement);
    observer?.observe(view.dom);
    return () => {
      observer?.disconnect();
      setFits(false);
    };
  }, [besideWanted, view, anchor, width, gap]);
  const beside = besideWanted && fits;

  const besideAnchor = useMemo(
    () =>
      beside && view && anchor
        ? {
            ...anchor,
            getBoundingClientRect: () => {
              const line = anchor.getBoundingClientRect();
              return new DOMRect(columnEnd(view), line.y, 0, line.height);
            },
          }
        : null,
    [beside, view, anchor],
  );
  // The gap along the line is in the anchor: as an align offset, shifting to stay on screen would take it back.
  const afterAnchor = useMemo(
    () =>
      endAnchor && {
        ...endAnchor,
        getBoundingClientRect: () => {
          const end = endAnchor.getBoundingClientRect();
          return new DOMRect(end.x + gap, end.y, end.width, end.height);
        },
      },
    [endAnchor, gap],
  );

  if (dockAnchor)
    return { anchor: dockAnchor, side: "top", align: "center", sideOffset: gap, collisionBoundary: undefined, hidesWithAnchor: false, ref: setPopup };
  const boundary = (open && view && scrollerOf(view.dom)) || undefined;
  if (besideAnchor)
    return { anchor: besideAnchor, side: "right", align: "start", sideOffset: gap, collisionBoundary: boundary, hidesWithAnchor: true, ref: setPopup };
  if (placement === "above")
    return { anchor, side: "top", align: "center", sideOffset: gap, collisionBoundary: boundary, hidesWithAnchor: true, ref: setPopup };
  return { anchor: afterAnchor, side: "bottom", align: "start", sideOffset: gap, collisionBoundary: undefined, hidesWithAnchor: false, ref: setPopup };
}
