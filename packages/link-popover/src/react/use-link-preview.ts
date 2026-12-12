import { type LinkPreviewTarget, previewTargetAt } from "@editor-components/link-popover";
import { previewTargetOf } from "#internal";
import { elementAnchor, rangeAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";

/** Options for `useLinkPreview`. */
export interface UseLinkPreviewOptions {
  /** How long the pointer or the selection rests on a link or mention before its card opens, in ms. Default 500. */
  delay?: number;
  /** How long the pointer may be off both the link and the card before the card closes, in ms. Default 150. */
  closeDelay?: number;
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

interface PreviewState {
  /** The card showing. */
  shown: Preview | null;
  /** What the pointer or the selection rests on, until it has rested long enough to show. */
  resting: Preview | null;
  /** The pointer is off both the link and the card the pointer opened: it closes after `closeDelay`. */
  leaving: boolean;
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

const show = (preview: Preview | null): PreviewState => ({ shown: preview, resting: null, leaving: false });
const followsPointer = (preview: Preview | null) => !!preview && preview.source !== SELECTION;
/** A link or mention under the pointer stops resting; one the selection is on still opens. */
const unrest = (state: PreviewState): PreviewState => (followsPointer(state.resting) ? { ...state, resting: null } : state);

function reduce(state: PreviewState, action: Action): PreviewState {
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

// By node type, as `instanceof` can't tell a node of another window (an editor in an iframe).
const isElement = (target: EventTarget | null): target is Element => !!target && "nodeType" in target && target.nodeType === 1;
const isNode = (target: EventTarget | null): target is Node => !!target && "nodeType" in target;

/**
 * A card for the link or mention the pointer rests on, or the selection is on, in the editor: a
 * selected mention, or the cursor in a link when the editor has no link popover. `pending` says which
 * before the card opens, to start loading what it holds. Moving from one to another while a card
 * shows switches at once. Typing closes the card. Hovering needs a pointer that can hover; the
 * selection works everywhere, so keyboard users get the same card.
 */
export function useLinkPreview({ delay = 500, closeDelay = 150 }: UseLinkPreviewOptions = {}): UseLinkPreview {
  const view = useEditorView();
  const [state, dispatch] = useReducer(reduce, { shown: null, resting: null, leaving: false });

  // Resting long enough opens the card; a selection resting on a link it types in keeps its place.
  const resting = state.resting && (state.resting.source === SELECTION ? `${SELECTION}:${idOf(state.resting.target)}` : state.resting.source);
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => dispatch({ type: "open" }), delay);
    return () => clearTimeout(timer);
  }, [resting, delay]);
  useEffect(() => {
    if (!state.leaving) return;
    const timer = setTimeout(() => dispatch({ type: "close" }), closeDelay);
    return () => clearTimeout(timer);
  }, [state.leaving, closeDelay]);

  // Keys: Escape closes any card; any other closes one the pointer opened, and stops one from opening.
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const keydown = (event: KeyboardEvent) => dispatch({ type: "key", escape: event.key === "Escape" });
    dom.addEventListener("keydown", keydown);
    return () => dom.removeEventListener("keydown", keydown);
  }, [view]);

  // The pointer, its link or mention read from the document as it arrives.
  useEffect(() => {
    if (!view?.dom.ownerDocument.defaultView?.matchMedia?.("(hover: hover)").matches) return;
    const { dom } = view;
    const over = (event: PointerEvent) => {
      const element = isElement(event.target) ? event.target.closest("a[href], [data-node=mention]") : null;
      const target = element && dom.contains(element) ? previewTargetAt(view, element) : null;
      dispatch(element && target ? { type: "over", preview: { source: element, target } } : { type: "leave" });
    };
    // Onto the card is staying, which the card says.
    const leave = (event: PointerEvent) => {
      if (!(isElement(event.relatedTarget) && event.relatedTarget.closest("[data-slot=link-preview]"))) dispatch({ type: "leave" });
    };
    dom.addEventListener("pointerover", over);
    dom.addEventListener("pointerleave", leave);
    return () => {
      dom.removeEventListener("pointerover", over);
      dom.removeEventListener("pointerleave", leave);
    };
  }, [view]);

  // The selection, while the editor has focus.
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const focus = () => setFocused(true);
    const blur = () => setFocused(false);
    setFocused(view.hasFocus());
    dom.addEventListener("focus", focus);
    dom.addEventListener("blur", blur);
    return () => {
      dom.removeEventListener("focus", focus);
      dom.removeEventListener("blur", blur);
    };
  }, [view]);
  const selected = useEditorState(previewTargetOf, (a, b) => keyOf(a) === keyOf(b));
  const selection = focused ? selected : null;
  useEffect(() => dispatch({ type: "select", target: selection }), [selection]);

  const shown = live(state.shown);
  const anchor = useMemo(() => {
    if (!view || !shown) return null;
    const { source, target } = shown;
    if (source !== SELECTION) return elementAnchor(() => source);
    if (target.kind === "link") return rangeAnchor(view, target);
    return elementAnchor(() => {
      const dom = view.nodeDOM(target.pos);
      return isElement(dom) ? dom : null;
    }, view.dom);
  }, [view, shown]);
  const popupProps = useMemo(
    () => ({
      "data-slot": "link-preview" as const,
      onPointerEnter: () => dispatch({ type: "stay" }),
      // Back onto the text is the editor's to say.
      onPointerLeave: (e: ReactPointerEvent) => {
        if (!(isNode(e.relatedTarget) && view?.dom.contains(e.relatedTarget))) dispatch({ type: "leave" });
      },
    }),
    [view],
  );
  const close = useCallback(() => dispatch({ type: "close" }), []);
  return { open: !!shown, target: shown?.target ?? null, pending: live(state.resting)?.target ?? null, anchor, popupProps, close };
}
