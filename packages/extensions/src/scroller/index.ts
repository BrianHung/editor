/** @internal Options for `scrollerOf`. */
export interface ScrollerOptions {
  /** Only an element whose content overflows it, so one that scrolls now. */
  overflowing?: boolean | undefined;
}

/**
 * @internal The nearest element above `el` that scrolls vertically, or null when only the page does. With
 * `overflowing`, only one whose content overflows it.
 */
export function scrollerOf(el: Element, { overflowing = false }: ScrollerOptions = {}): HTMLElement | null {
  const win = el.ownerDocument.defaultView;
  for (let at = el.parentElement; win && at && at !== at.ownerDocument.documentElement; at = at.parentElement) {
    const { overflowY } = win.getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && (!overflowing || at.scrollHeight > at.clientHeight)) return at;
  }
  return null;
}
