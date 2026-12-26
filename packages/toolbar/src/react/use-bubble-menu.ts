import { bubbleMenuOf, bubbleMenu, bubbleMenuShows } from "@editor-components/toolbar";
import { type EditorState, Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type KeyboardEvent as ReactKeyboardEvent, type RefCallback, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { rangeAnchor, useEditorState, useEditorView, useEffectListener, useExtension, type VirtualAnchor } from "@editor-components/react";
import { type ChangeReason, type Extension, isDOMNode, isDOMElement, plugin, Prec, scrollerOf, coordsAtPosOrNull } from "@editor-components/core";
import { useIsomorphicLayoutEffect } from "@editor-components/react-internal";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";

/** Options for `useBubbleMenu`: when it shows, and where. */
export interface UseBubbleMenuOptions extends BubblePlacementOptions {
  /** Whether to show for this selection. By default: some text is selected, outside code (`textSelected`). */
  show?: ((state: EditorState) => boolean) | undefined;
}

/** Where a bubble menu shows, and whether it does. */
export interface BubbleAnchors {
  /** Whether it shows (`bubbleMenuShows`): text is selected and the editor or the toolbar has focus. */
  open: boolean;
  /** The selection's box. */
  anchor: VirtualAnchor | null;
  /** Where the selection ends: a zero-width box at the end of its last line, for a menu that opens after the text rather than over it. */
  endAnchor: VirtualAnchor | null;
}

/** What `useBubbleMenu` returns. */
export interface UseBubbleMenu extends BubbleAnchors {
  /**
   * The positioner's props, as Base UI's and Floating UI's take them: where `placement` puts it
   * (or the dock, on a phone), and `hidesWithAnchor`, whether to hide it once the selection scrolls
   * out of sight. `popupProps.ref` measures the popup for it.
   */
  position: BubblePosition;
  /** Why it last changed (`BubbleMenuState.source`): `"pointer"`, `"keyboard"`, `"focus"`, `"focus-out"`. */
  reason: ChangeReason;
  /** Spread on the toolbar's popup. */
  popupProps: {
    "data-slot": "bubble-menu";
    ref: RefCallback<HTMLElement>;
    onFocus: () => void;
    onBlur: () => void;
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void;
  };
  /** Spread on any popup the toolbar opens in its own portal (a menu), so focus moving into it doesn't count as leaving. */
  partProps: { onFocus: () => void; onBlur: () => void };
}

/** The end of a range as an anchor: a zero-width box after its last character, on that character's line. */
const endOf = (view: EditorView, to: number): VirtualAnchor => ({
  getBoundingClientRect: () => {
    if (view.isDestroyed) return new DOMRect();
    const end = coordsAtPosOrNull(view, to, -1);
    return end ? new DOMRect(end.right, end.top, 0, end.bottom - end.top) : new DOMRect();
  },
  contextElement: view.dom,
});

const noReason: ChangeReason = "imperative";

const TABBABLE = "a[href], button, input, select, textarea, [contenteditable=true], [tabindex]";

/**
 * Focus the first stop after the editor in the page's tab order, outside `popup`: where Tab goes
 * from a toolbar that floats over the editor, as if it sat just after it. A stop is one that keeps
 * focus, which a popup's focus guard, sending it on, doesn't. False when there is none. Positive
 * tabindexes aren't ordered; nothing in the editor's own parts uses them.
 */
function focusAfter(view: EditorView, popup: HTMLElement): boolean {
  const doc = view.dom.ownerDocument;
  for (const el of doc.querySelectorAll<HTMLElement>(TABBABLE)) {
    const after = view.dom.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
    if (!after || view.dom.contains(el) || popup.contains(el) || el.tabIndex < 0 || el.matches(":disabled")) continue;
    if (el.closest("[hidden], [inert], [aria-hidden=true]") || !el.getClientRects().length) continue;
    el.focus();
    if (doc.activeElement === el) return true;
  }
  return false;
}

/**
 * When and where a toolbar over the selected text shows, read from `bubbleMenu`'s state: while text
 * is selected and the editor or the toolbar has focus, not while the pointer drags, and never in
 * `"view"`. Focus in the toolbar is the one thing it keeps itself: the editor knows only its own.
 * Under `Editor.Root` it adds `bubbleMenu()` itself; under a `<ProseMirror>` of the app's own, put
 * `bubbleMenu()` in its state. It is closed until the editor has it.
 */
export function useBubbleMenu({ show, placement, offset, dock }: UseBubbleMenuOptions = {}): UseBubbleMenu {
  // Asked once: an editor given `bubbleMenu()` keeps it, and one the hook gave it keeps the hook's.
  const given = useEditorState((state) => bubbleMenuOf(state) !== null);
  const [adds] = useState(!given);
  useExtension(adds ? bubbleMenu() : null);
  const view = useEditorView();
  // Focus in the toolbar or a part. Moving between them blurs one and focuses the next in the same
  // task, so a blur waits a moment for the focus that follows it.
  const [toolbarFocused, setToolbarFocused] = useState(false);
  const { open, from, to, reason } = useEditorState((state) => {
    const menu = bubbleMenuOf(state);
    const { from, to } = state.selection;
    if (!menu) return { open: false, from, to, reason: noReason };
    return { open: bubbleMenuShows(state, { show, toolbarFocused }), from, to, reason: menu.source.reason };
  });

  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onFocus = useCallback(() => {
    clearTimeout(leaving.current);
    setToolbarFocused(true);
  }, []);
  const onBlur = useCallback(() => {
    clearTimeout(leaving.current);
    leaving.current = setTimeout(() => setToolbarFocused(false));
  }, []);
  useEffect(() => () => clearTimeout(leaving.current), []);

  // Into the toolbar when asked (`bubbleMenu.focus`); Escape back out.
  const element = useRef<HTMLElement | null>(null);
  const ref = useCallback((node: HTMLElement | null) => {
    element.current = node;
  }, []);
  useEffectListener(bubbleMenu.focusRequested, () => {
    element.current?.querySelector<HTMLElement>("button:not([aria-disabled=true]):not(:disabled)")?.focus();
  });
  // Escape goes back to the text, and so does Shift+Tab; Tab goes on to the page's next stop after
  // the editor, or back to the text where there is none. The toolbar is portaled to the end of the
  // page, so the browser's own Tab would leave focus nowhere.
  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>) => {
      // Only from the toolbar itself: a popup it opened (a menu) has its own keys.
      if (!view || e.defaultPrevented || !(isDOMNode(e.target) && e.currentTarget.contains(e.target))) return;
      if (e.key === "Escape" || (e.key === "Tab" && e.shiftKey)) {
        e.preventDefault();
        view.focus();
      } else if (e.key === "Tab" && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (!focusAfter(view, e.currentTarget)) view.focus();
      }
    },
    [view],
  );
  const shown = !!view && open;
  const anchor = useMemo(() => (view ? rangeAnchor(view, { from, to }) : null), [view, from, to]);
  const endAnchor = useMemo(() => (view ? endOf(view, to) : null), [view, to]);
  const { ref: measure, ...position } = useBubblePlacement({ open: shown, anchor, endAnchor }, { placement, offset, dock });
  return {
    open: shown,
    reason,
    anchor,
    endAnchor,
    position,
    popupProps: { "data-slot": "bubble-menu", ref: useMergedDOMRefs(ref ?? null, measure ?? null), onFocus, onBlur, onKeyDown },
    partProps: useMemo(() => ({ onFocus, onBlur }), [onFocus, onBlur]),
  };
}

/**
 * Where a toolbar over the selected text goes: `"above"` the selection; `"after"` it, under its last
 * line from where it ends; or `"beside"` the text column, level with the selection, while what the
 * text scrolls in has room for it there, and after the selection where it hasn't.
 */
export type BubblePlacement = "above" | "after" | "beside";

/** Where `useBubbleMenu` places its toolbar. */
export interface BubblePlacementOptions {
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

/** `useBubbleMenu`'s `position`: the positioner's props, as Base UI's and Floating UI's take them. */
export interface BubblePosition {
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
}

const PHONE = "(max-width: 639px)";

const media = (win: Window | null, query: string | null) => (query && typeof win?.matchMedia === "function" ? win.matchMedia(query) : null);

/** Whether `query` matches in the editor's window, kept as it changes; false on the server, for null, and where the window has no `matchMedia` (jsdom). */
function useMatches(view: EditorView | null, query: string | null): boolean {
  const win = view?.dom.ownerDocument.defaultView ?? null;
  return useSyncExternalStore(
    useCallback(
      (changed) => {
        const list = media(win, query);
        if (!list) return () => {};
        list.addEventListener("change", changed);
        return () => list.removeEventListener("change", changed);
      },
      [win, query],
    ),
    () => !!media(win, query)?.matches,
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
      contextElement: undefined,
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

type Margin = { top: number; right: number; bottom: number; left: number };

/** The margins the dock adds, so one of them is never read as what the view had before it. */
const dockMargins = new WeakSet<object>();

/** The view's `scrollMargin` as ProseMirror reads it, apart from the dock's: a number for every side, 5 by default. */
function viewMargin(view: EditorView): Margin {
  const given = view.someProp("scrollMargin", (margin) => (typeof margin === "object" && dockMargins.has(margin) ? undefined : margin));
  const n = (side: keyof Margin) => (typeof given === "number" ? given : (given?.[side] ?? 5));
  return { top: n("top"), right: n("right"), bottom: n("bottom"), left: n("left") };
}

/** Scroll the selection into view once the view has laid out what just changed. */
const scrollSelection = (view: EditorView) =>
  view.dom.ownerDocument.defaultView?.requestAnimationFrame(() => {
    if (!view.isDestroyed) view.dispatch(view.state.tr.scrollIntoView());
  });

/**
 * The view's `scrollMargin` with `height` more at its foot, while a docked toolbar covers that much
 * above the keyboard: ProseMirror then scrolls the selection clear of it, and the selection is
 * scrolled clear as soon as it docks.
 */
function dockMargin(view: EditorView, height: number): Extension {
  const base = viewMargin(view);
  const margin: Margin = { ...base, bottom: base.bottom + height };
  dockMargins.add(margin);
  return Prec.highest(
    plugin.of(
      new Plugin({
        props: { scrollMargin: margin },
        view: (view) => {
          scrollSelection(view);
          return {};
        },
      }),
    ),
  );
}

/** `popup`'s size, kept as it changes. */
function usePopupSize(popup: HTMLElement | null): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useIsomorphicLayoutEffect(() => {
    if (!popup) return;
    const measure = () =>
      setSize((was) => (was.width === popup.offsetWidth && was.height === popup.offsetHeight ? was : { width: popup.offsetWidth, height: popup.offsetHeight }));
    measure();
    const ResizeObserver = popup.ownerDocument.defaultView?.ResizeObserver;
    if (!ResizeObserver) return;
    const observer = new ResizeObserver(measure);
    observer.observe(popup);
    return () => observer.disconnect();
  }, [popup]);
  return size;
}

/**
 * While a docked toolbar covers `covered` pixels at the foot of the screen, the view keeps the
 * selection above it, and scrolls it clear again as the keyboard comes up under it (not as the page
 * is scrolled).
 */
function useDockMargin(view: EditorView | null, covered: number) {
  useExtension(useMemo(() => (view && covered ? dockMargin(view, covered) : null), [view, covered]));
  useEffect(() => {
    const viewport = view?.dom.ownerDocument.defaultView?.visualViewport;
    if (!view || !covered || !viewport) return;
    const resized = () => scrollSelection(view);
    viewport.addEventListener("resize", resized);
    return () => viewport.removeEventListener("resize", resized);
  }, [view, covered]);
}

/**
 * Where a toolbar over the selected text goes: above or after the selection, or beside the text
 * column while it fits there, and docked above the keyboard on a phone, where the view scrolls the
 * selection clear of it (its `scrollMargin` grows by the toolbar's height). The geometry is the
 * editor's own document's, so it works in a frame, and beside the column it fits again whenever the
 * popup's width changes (a field swapped in for its buttons) or what the text scrolls in is resized.
 */
export function useBubblePlacement(
  { open, anchor, endAnchor }: BubbleAnchors,
  { placement = "after", offset, dock = PHONE }: BubblePlacementOptions,
): BubblePosition & { ref: RefCallback<HTMLElement> } {
  const view = useEditorView();
  const docked = useMatches(view, dock);
  const dockAnchor = useDock(view, docked);
  const gap = offset ?? (placement === "above" || docked ? 8 : 16);

  const [popup, setPopup] = useState<HTMLElement | null>(null);
  const { width, height } = usePopupSize(popup);
  useDockMargin(view, docked && open && height ? height + 2 * gap : 0);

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
