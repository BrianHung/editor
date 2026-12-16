import { useIsomorphicLayoutEffect } from "@editor-components/react";
import { useEffect, useRef, useState } from "react";

/** Options for `useCompletionPreview`. */
export interface UseCompletionPreviewOptions<T> {
  /** Whether the list shows. */
  open: boolean;
  /** The highlighted option's index, `useAutocomplete().highlighted`. */
  highlighted: number;
  /** The highlighted option's preview, if it has one. */
  preview: T | undefined;
}

/** What `useCompletionPreview` returns. */
export interface CompletionPreview<T> {
  /** The preview to show: the highlighted option's, once the highlight has moved since the list opened. */
  preview: T | undefined;
  /** The highlighted row's middle, in pixels from the popup's top, for the preview to center on; null until measured. */
  top: number | null;
}

/**
 * A preview beside a completion list's popup: the highlighted option's, and where its row's middle
 * is, measured again as the highlight moves and the list scrolls. It waits for the first move through
 * the rows, by the keys or the pointer over `popup`, as Notion's does: a list just opened shows only its rows.
 */
export function useCompletionPreview<T>(popup: HTMLElement | null, { open, highlighted, preview }: UseCompletionPreviewOptions<T>): CompletionPreview<T> {
  const [moved, setMoved] = useState(false);
  const openedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!open) {
      openedAt.current = null;
      setMoved(false);
    } else if (openedAt.current === null) openedAt.current = highlighted;
    else if (highlighted !== openedAt.current) setMoved(true);
  }, [open, highlighted]);
  useEffect(() => {
    if (!open || !popup) return;
    const move = () => setMoved(true);
    popup.addEventListener("pointermove", move, { once: true });
    return () => popup.removeEventListener("pointermove", move);
  }, [open, popup]);
  const shown = open && moved ? preview : undefined;
  const [top, setTop] = useState<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again when the highlight moves.
  useIsomorphicLayoutEffect(() => {
    if (!shown) return;
    let frame = 0;
    const place = () => {
      const row = popup?.querySelector<HTMLElement>("[data-slot=autocomplete-item][data-highlighted]");
      const box = popup?.getBoundingClientRect();
      // The popup mounts a frame after the list opens: look again then.
      if (!row || !box) {
        frame = requestAnimationFrame(place);
        return;
      }
      const r = row.getBoundingClientRect();
      setTop(r.top + r.height / 2 - box.top);
    };
    place();
    const list = popup?.querySelector("[data-slot=autocomplete-list]");
    list?.addEventListener("scroll", place);
    return () => {
      cancelAnimationFrame(frame);
      list?.removeEventListener("scroll", place);
    };
  }, [shown, highlighted, popup]);
  return { preview: shown, top };
}
