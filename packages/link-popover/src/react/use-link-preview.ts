import { isDOMElement, isDOMNode } from "@editor-components/core";
import { isLinkEditorOpen, type LinkPreviewTarget, previewTargetAt } from "@editor-components/link-popover";
import { linkPopoverTarget, previewTargetOf } from "#internal";
import { elementAnchor, rangeAnchor, useEditorState, useEditorView, useFocusChange, type VirtualAnchor } from "@editor-components/react";
import type { Dispatch, PointerEvent as ReactPointerEvent } from "react";
import type { EditorView } from "prosemirror-view";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";

/** Options for `useLinkPreview`. */
export interface UseLinkPreviewOptions {
  /** How long the pointer or the selection rests on a link or mention before its card opens, in ms. Default 500. */
  delay?: number | undefined;
  /** How long the pointer may be off both the link and the card before the card closes, in ms. Default 150. */
  closeDelay?: number | undefined;
}

/** What `useLinkPreview` returns. */
export interface UseLinkPreview {
  /** Whether a card should show. */
  open: boolean;
  /** What it is for. */
  target: LinkPreviewTarget | null;
  /**
   * The link or mention resting under the pointer or the selection before its card opens, so its
   * content can load during the delay; null once the card opens or it moves off.
   */
  pending: LinkPreviewTarget | null;
  /** The link or mention to place the card against. */
  anchor: VirtualAnchor | null;
  /** Spread on the card, so the pointer can move onto it and stay. */
  popupProps: { "data-slot": "link-preview"; onPointerEnter: () => void; onPointerLeave: (e: ReactPointerEvent) => void };
  /** Close the card now (Escape, or a click inside it that goes elsewhere). */
  close: () => void;
}

/** The card follows the selection rather than an element under the pointer. */
const SELECTION = "selection";

/** A card's target, and what it follows: the element the pointer rests on, or the selection. */
interface Preview {
  readonly source: Element | typeof SELECTION;
  readonly target: LinkPreviewTarget;
}

interface Cards {
  /** The card showing. */
  shown: Preview | null;
  /** What the pointer or the selection rests on, until it has rested long enough to show. */
  resting: Preview | null;
  /** The pointer is off both the link and the card the pointer opened: it closes after `closeDelay`. */
  leaving: boolean;
}

interface PreviewState extends Cards {
  /** The link or mention the selection was last on (`keyOf`), taken in as the hook renders. */
  selected: string;
}

type Action =
  | { type: "over"; preview: Preview }
  | { type: "select"; target: LinkPreviewTarget | null }
  | { type: "leave" }
  | { type: "stay" }
  | { type: "key"; escape: boolean }
  | { type: "open" }
  | { type: "close" };

/** Which link or mention a target is, through typing that makes a link longer. */
const idOf = (t: LinkPreviewTarget) => (t.kind === "link" ? `link:${t.from}:${t.href}` : `mention:${t.pos}:${t.id}`);
const keyOf = (t: LinkPreviewTarget | null) => (!t ? "" : t.kind === "link" ? `${idOf(t)}:${t.to}` : idOf(t));

const show = (preview: Preview | null): Cards => ({ shown: preview, resting: null, leaving: false });
const followsPointer = (preview: Preview | null) => !!preview && preview.source !== SELECTION;
/** A link or mention under the pointer stops resting; one the selection is on still opens. */
const unrest = (state: Cards): Cards => (followsPointer(state.resting) ? { ...state, resting: null } : state);

const reduce = (state: PreviewState, action: Action): PreviewState => ({
  ...step(state, action),
  selected: action.type === "select" ? keyOf(action.target) : state.selected,
});

function step(state: Cards, action: Action): Cards {
  switch (action.type) {
    // Onto a link or mention: while a card shows, it switches at once; otherwise it opens after the delay.
    case "over": {
      const { shown, resting } = state;
      if (shown?.source === action.preview.source || (!shown && resting?.source === action.preview.source)) return { ...state, leaving: false };
      return shown ? show(action.preview) : { ...state, resting: action.preview, leaving: false };
    }
    // The selection is on a new link or mention, or none. A card the pointer opened stays; one the
    // selection opened switches at once, keeping its place in the delay while it is the same.
    case "select": {
      const { shown, resting } = state;
      const preview: Preview | null = action.target && { source: SELECTION, target: action.target };
      if (!preview) return shown?.source === SELECTION ? show(null) : resting?.source === SELECTION ? { ...state, resting: null } : state;
      if (shown?.source === SELECTION || (shown && !shown.source.isConnected)) return show(preview);
      return shown ? state : { ...state, resting: preview };
    }
    // Nothing shown, nothing to close: a card the selection is about to open stays coming.
    case "leave":
      return followsPointer(state.shown) ? { ...unrest(state), leaving: true } : unrest(state);
    case "stay":
      return state.leaving ? { ...state, leaving: false } : state;
    // Escape closes any card, and any key one the pointer opened.
    case "key":
      return action.escape || followsPointer(state.shown) ? show(null) : unrest(state);
    case "open":
      return state.resting ? show(state.resting) : state;
    case "close":
      return state.shown || state.resting ? show(null) : state;
  }
}

/** The preview a still-connected source has: a card whose link or mention an edit removed has none. */
const live = (preview: Preview | null) => (preview && (preview.source === SELECTION || preview.source.isConnected) ? preview : null);

/** The timers between the reducer's states: resting long enough opens the card, leaving long enough closes it. */
function usePreviewTimers(state: PreviewState, dispatch: Dispatch<Action>, delay: number, closeDelay: number) {
  // A selection resting on a link it types in keeps its place.
  const resting = state.resting && (state.resting.source === SELECTION ? `${SELECTION}:${idOf(state.resting.target)}` : state.resting.source);
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => dispatch({ type: "open" }), delay);
    return () => clearTimeout(timer);
  }, [resting, delay, dispatch]);
  useEffect(() => {
    if (!state.leaving) return;
    const timer = setTimeout(() => dispatch({ type: "close" }), closeDelay);
    return () => clearTimeout(timer);
  }, [state.leaving, closeDelay, dispatch]);
}

/** What the pointer and the keys say: the link or mention under the pointer, read as it arrives; Escape closes any card, another key one the pointer opened. */
function usePointerAndKeys(view: EditorView | null, dispatch: Dispatch<Action>) {
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const keydown = (event: KeyboardEvent) => dispatch({ type: "key", escape: event.key === "Escape" });
    dom.addEventListener("keydown", keydown);
    return () => dom.removeEventListener("keydown", keydown);
  }, [view, dispatch]);
  useEffect(() => {
    if (!view?.dom.ownerDocument.defaultView?.matchMedia?.("(hover: hover)").matches) return;
    const { dom } = view;
    const over = (event: PointerEvent) => {
      const element = isDOMElement(event.target) ? event.target.closest("a[href], [data-node=mention]") : null;
      const target = element && dom.contains(element) ? previewTargetAt(view, element) : null;
      dispatch(element && target ? { type: "over", preview: { source: element, target } } : { type: "leave" });
    };
    // Onto the card is staying, which the card says.
    const leave = (event: PointerEvent) => {
      if (!(isDOMElement(event.relatedTarget) && event.relatedTarget.closest("[data-slot=link-preview]"))) dispatch({ type: "leave" });
    };
    dom.addEventListener("pointerover", over);
    dom.addEventListener("pointerleave", leave);
    return () => {
      dom.removeEventListener("pointerover", over);
      dom.removeEventListener("pointerleave", leave);
    };
  }, [view, dispatch]);
}

/**
 * Text selected over the pointer's link has its toolbar up, and the link popover's own link has
 * the popover: the card waits, as Notion's does. One card for a link at a time. Gives a preview
 * unless one of those covers it.
 */
function useUncovered(focused: boolean) {
  const popoverRange = useEditorState((state) => {
    const range = linkPopoverTarget(state);
    // At a resting cursor the popover shows only while the text has focus; an edit shows regardless.
    return range && (focused || isLinkEditorOpen(state)) ? `${range.from}:${range.to}` : "";
  });
  const selectedRange = useEditorState(({ selection }) => (selection.empty ? "" : `${selection.from}:${selection.to}`));
  const covering = popoverRange || selectedRange;
  return (preview: Preview | null): Preview | null => {
    if (!covering || !preview || preview.source === SELECTION) return preview;
    const [from = 0, to = 0] = covering.split(":").map(Number);
    const { target } = preview;
    const [start, end] = target.kind === "link" ? [target.from, target.to] : [target.pos, target.pos + 1];
    return start < to && end > from ? null : preview;
  };
}

/**
 * A card for the link or mention the pointer rests on, or the selection is on, in the editor: a
 * selected mention, or the cursor in a link when the editor has no link popover. `pending` says which
 * before the card opens, to start loading what it holds. Moving from one to another while a card
 * shows switches at once. Escape closes the card, and any key one the pointer opened. Hovering needs a pointer that can hover; the
 * selection works everywhere, so keyboard users get the same card.
 */
export function useLinkPreview({ delay = 500, closeDelay = 150 }: UseLinkPreviewOptions = {}): UseLinkPreview {
  const view = useEditorView();
  const [state, dispatch] = useReducer(reduce, { shown: null, resting: null, leaving: false, selected: "" });
  usePreviewTimers(state, dispatch, delay, closeDelay);
  usePointerAndKeys(view, dispatch);

  // The selection, while the editor has focus.
  const [focused, setFocused] = useState(false);
  useFocusChange(setFocused);
  const selected = useEditorState(previewTargetOf, (a, b) => keyOf(a) === keyOf(b));
  const selection = focused ? selected : null;
  // Taken in as it renders, as React does with state from props: React renders again before
  // committing, so no frame shows the card behind the selection, as an effect's would.
  if (keyOf(selection) !== state.selected) dispatch({ type: "select", target: selection });

  const uncovered = useUncovered(focused);
  const shown = uncovered(live(state.shown));
  const anchor = useMemo(() => {
    if (!view || !shown) return null;
    const { source, target } = shown;
    if (source !== SELECTION) return elementAnchor(() => source);
    if (target.kind === "link") return rangeAnchor(view, target);
    return elementAnchor(() => {
      const dom = view.nodeDOM(target.pos);
      return isDOMElement(dom) ? dom : null;
    }, view.dom);
  }, [view, shown]);
  const popupProps = useMemo(
    () => ({
      "data-slot": "link-preview" as const,
      onPointerEnter: () => dispatch({ type: "stay" }),
      // Back onto the text is the editor's to say.
      onPointerLeave: (e: ReactPointerEvent) => {
        if (!(isDOMNode(e.relatedTarget) && view?.dom.contains(e.relatedTarget))) dispatch({ type: "leave" });
      },
    }),
    [view],
  );
  const close = useCallback(() => dispatch({ type: "close" }), []);
  return { open: !!shown, target: shown?.target ?? null, pending: uncovered(live(state.resting))?.target ?? null, anchor, popupProps, close };
}
