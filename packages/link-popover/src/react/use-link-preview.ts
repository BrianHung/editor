import { type LinkPreviewTarget, previewTargetAt, previewTargetOf } from "@editor-components/link-popover";
import { elementAnchor, rangeAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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
  popupProps: { "data-slot": "link-preview"; onPointerEnter: () => void; onPointerLeave: () => void };
  /** Close the card now (Escape, or a click inside it that goes elsewhere). */
  close: () => void;
}

/** The card follows the selection rather than an element under the pointer. */
const SELECTION = "selection";
type Source = Element | typeof SELECTION;

const keyOf = (t: LinkPreviewTarget | null) => (!t ? "" : t.kind === "link" ? `link:${t.from}:${t.to}:${t.href}` : `mention:${t.pos}:${t.id}`);
/** Which link or mention it is, through typing that makes a link longer. */
const idOf = (t: LinkPreviewTarget | null) => (!t ? "" : t.kind === "link" ? `link:${t.from}:${t.href}` : `mention:${t.pos}:${t.id}`);

/**
 * A card for the link or mention the pointer rests on, or the selection is on, in the editor: a
 * selected mention, or the cursor in a link when the editor has no link popover. `pending` says which
 * before the card opens, to start loading what it holds. Moving from one to another while a card
 * shows switches at once. Typing closes the card. Hovering needs a pointer that can hover; the
 * selection works everywhere, so keyboard users get the same card.
 */
export function useLinkPreview({ delay = 500, closeDelay = 150 }: UseLinkPreviewOptions = {}): UseLinkPreview {
  const view = useEditorView();
  const [shown, setShown] = useState<Source | null>(null);
  const [resting, setRestingState] = useState<Source | null>(null);
  const restingRef = useRef<Source | null>(null);
  const setResting = useCallback((source: Source | null) => {
    restingRef.current = source;
    setRestingState(source);
  }, []);
  const shownRef = useRef<Source | null>(null);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  // React tells the card the pointer arrived before the editor hears it left, so the card's word wins.
  const onCard = useRef(false);

  const show = useCallback(
    (source: Source | null) => {
      clearTimeout(opening.current);
      clearTimeout(closing.current);
      if (!source) onCard.current = false;
      shownRef.current = source;
      setResting(null);
      setShown(source);
    },
    [setResting],
  );
  const rest = useCallback(
    (source: Source) => {
      clearTimeout(opening.current);
      setResting(source);
      opening.current = setTimeout(() => show(source), delay);
    },
    [delay, show, setResting],
  );
  const stay = useCallback(() => clearTimeout(closing.current), []);
  // The pointer moving off, or a key, stops a link or mention under the pointer from opening; one the
  // selection is on still opens.
  const unrest = useCallback(() => {
    if (restingRef.current === SELECTION) return;
    clearTimeout(opening.current);
    setResting(null);
  }, [setResting]);
  const leave = useCallback(() => {
    unrest();
    // Nothing shown, nothing to close: a card the selection is about to open stays coming.
    if (onCard.current || !shownRef.current || shownRef.current === SELECTION) return;
    clearTimeout(closing.current);
    closing.current = setTimeout(() => show(null), closeDelay);
  }, [closeDelay, show, unrest]);
  const close = useCallback(() => show(null), [show]);

  // Typing closes a card the pointer opened; one the selection opened follows the selection, and
  // Escape closes either. A key can move the selection onto a mention before this hears it.
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" || (shownRef.current !== SELECTION && shownRef.current)) close();
      else unrest();
    };
    dom.addEventListener("keydown", keydown);
    return () => dom.removeEventListener("keydown", keydown);
  }, [view, close, unrest]);

  // The pointer.
  useEffect(() => {
    if (!view?.dom.ownerDocument.defaultView?.matchMedia?.("(hover: hover)").matches) return;
    const { dom } = view;
    const over = (event: PointerEvent) => {
      const element = event.target instanceof Element ? event.target.closest("a[href], [data-node=mention]") : null;
      if (!element || !dom.contains(element) || !previewTargetAt(view, element)) return leave();
      stay();
      if (element === shownRef.current) return;
      if (shownRef.current) show(element);
      else rest(element);
    };
    dom.addEventListener("pointerover", over);
    dom.addEventListener("pointerleave", leave);
    return () => {
      dom.removeEventListener("pointerover", over);
      dom.removeEventListener("pointerleave", leave);
      clearTimeout(opening.current);
      clearTimeout(closing.current);
    };
  }, [view, show, rest, stay, leave]);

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
  const selectedKey = focused ? idOf(selected) : "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new selected target, or none, is what changes it.
  useEffect(() => {
    const current = shownRef.current;
    if (!selectedKey) {
      if (current === SELECTION) show(null);
      else if (restingRef.current === SELECTION) {
        clearTimeout(opening.current);
        setResting(null);
      }
      return;
    }
    // A card the pointer opened stays; one the selection opened switches at once.
    if (current === SELECTION || (current && !current.isConnected)) show(SELECTION);
    else if (!current) rest(SELECTION);
  }, [selectedKey]);

  const targetOf = (source: Source | null): LinkPreviewTarget | null => {
    if (!source || !view) return null;
    if (source === SELECTION) return selectedKey ? selected : null;
    // An edit that removes the link or mention takes its card with it.
    return source.isConnected ? previewTargetAt(view, source) : null;
  };
  const target = targetOf(shown);
  const pending = targetOf(resting);
  const targetKey = keyOf(target);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new anchor for each link or mention, kept while it is the same.
  const anchor = useMemo(() => {
    if (!view || !target || !shown) return null;
    if (shown !== SELECTION) return elementAnchor(() => shown);
    if (target.kind === "link") return rangeAnchor(view, target);
    const pos = target.pos;
    return elementAnchor(() => {
      const dom = view.nodeDOM(pos);
      return dom instanceof Element ? dom : null;
    }, view.dom);
  }, [view, shown, targetKey]);
  const popupProps = useMemo(
    () => ({
      "data-slot": "link-preview" as const,
      onPointerEnter: () => {
        onCard.current = true;
        stay();
      },
      onPointerLeave: () => {
        onCard.current = false;
        leave();
      },
    }),
    [stay, leave],
  );
  return { open: !!target, target, pending, anchor, popupProps, close };
}
