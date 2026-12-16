import { useCallback, useEffect, useRef, useState } from "react";

/** What `useCopy` gives: `copy(text)` puts text on the clipboard, and `copied` is true for a moment after. */
export interface UseCopy {
  copied: boolean;
  copy: (text: string) => void;
}

/** Options for `useCopy`. */
export interface UseCopyOptions {
  /** How long `copied` stays true after a copy, in ms. Default 1500. */
  duration?: number | undefined;
}

/**
 * Copy text to the clipboard, with `copied` true for `duration` ms after (for a "Copied" label or a
 * check), from the last copy. A refused copy (no permission, or the page isn't focused) copied
 * nothing, so nothing shows.
 */
export function useCopy({ duration = 1500 }: UseCopyOptions = {}): UseCopy {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  const copy = useCallback(
    (text: string) => {
      navigator.clipboard?.writeText(text).then(
        () => {
          if (!live.current) return;
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), duration);
        },
        () => {},
      );
    },
    [duration],
  );
  return { copied, copy };
}
