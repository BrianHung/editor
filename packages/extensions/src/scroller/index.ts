/**
 * The nearest element above `el` that scrolls vertically, or null when only the page does. With
 * `scrolling`, only one whose content overflows it.
 */
export function scrollerOf(el: Element, scrolling = false): HTMLElement | null {
  const win = el.ownerDocument.defaultView;
  for (let at = el.parentElement; win && at && at !== at.ownerDocument.documentElement; at = at.parentElement) {
    const { overflowY } = win.getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && (!scrolling || at.scrollHeight > at.clientHeight)) return at;
  }
  return null;
}
