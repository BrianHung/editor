import { type PreviewTarget, previewElement, previewTarget } from "@editor-components/hover-preview";
import { elementAnchor, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface HoverPreviewOptions {
  /** How long the pointer rests on a link or mention before its card opens, in ms. Default 500. */
  delay?: number;
  /** How long the pointer may be off both the link and the card before the card closes, in ms. Default 150. */
  closeDelay?: number;
}

export interface UseHoverPreview {
  /** Whether a card should show. */
  open: boolean;
  /** What it is for. */
  target: PreviewTarget | null;
  /**
   * The link or mention the pointer is resting on before its card opens, so its content can load
   * during the delay; null once the card opens or the pointer moves off.
   */
  pending: PreviewTarget | null;
  /** The link or mention to place the card against. */
  anchor: VirtualAnchor | null;
  /** Spread on the card, so the pointer can move onto it and stay. */
  popupProps: { onPointerEnter: () => void; onPointerLeave: () => void };
  /** Close the card now (Escape, or a click inside it that goes elsewhere). */
  close: () => void;
}

/**
 * The link or mention under the pointer in the editor, once the pointer has rested on it, and the
 * one it is resting on before then (`pending`), to start loading what its card holds. Moving
 * from one to another while a card shows switches at once. Typing closes the card. Only where the
 * pointer can hover: touch screens get no card.
 */
export function useHoverPreview({ delay = 500, closeDelay = 150 }: HoverPreviewOptions = {}): UseHoverPreview {
  const view = useEditorView();
  const [shownElement, setShownElement] = useState<Element | null>(null);
  const [resting, setResting] = useState<Element | null>(null);
  const shown = useRef<Element | null>(null);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  // React tells the card the pointer arrived before the editor hears it left, so the card's word wins.
  const onCard = useRef(false);

  const show = useCallback((element: Element | null) => {
    clearTimeout(opening.current);
    clearTimeout(closing.current);
    if (!element) onCard.current = false;
    shown.current = element;
    setResting(null);
    setShownElement(element);
  }, []);
  const stay = useCallback(() => clearTimeout(closing.current), []);
  const leave = useCallback(() => {
    clearTimeout(opening.current);
    setResting(null);
    if (onCard.current) return;
    clearTimeout(closing.current);
    closing.current = setTimeout(() => show(null), closeDelay);
  }, [closeDelay, show]);
  const close = useCallback(() => show(null), [show]);

  useEffect(() => {
    const dom = view?.dom;
    if (!dom || !window.matchMedia?.("(hover: hover)").matches) return;
    const over = (event: PointerEvent) => {
      const element = previewElement(event.target instanceof Element ? event.target : null, dom);
      if (!element) return leave();
      stay();
      if (element === shown.current) return;
      clearTimeout(opening.current);
      if (shown.current) show(element);
      else {
        setResting(element);
        opening.current = setTimeout(() => show(element), delay);
      }
    };
    dom.addEventListener("pointerover", over);
    dom.addEventListener("pointerleave", leave);
    dom.addEventListener("keydown", close);
    return () => {
      dom.removeEventListener("pointerover", over);
      dom.removeEventListener("pointerleave", leave);
      dom.removeEventListener("keydown", close);
      clearTimeout(opening.current);
      clearTimeout(closing.current);
    };
  }, [view, delay, show, stay, leave, close]);

  // An edit that removes the link or mention takes its card with it.
  const live = shownElement?.isConnected ? shownElement : null;
  const target = live && view ? previewTarget(live, view.dom) : null;
  const pending = resting?.isConnected && view ? previewTarget(resting, view.dom) : null;
  const popupProps = useMemo(
    () => ({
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
  const element = target ? live : null;
  const anchor = useMemo(() => (element ? elementAnchor(() => element) : null), [element]);
  return { open: !!target, target, pending, anchor, popupProps, close };
}

export type { PreviewTarget } from "@editor-components/hover-preview";
