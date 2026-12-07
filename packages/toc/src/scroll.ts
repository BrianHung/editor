/** The nearest ancestor that scrolls vertically, or null for the page. */
export function scrollParent(el: Element): Element | null {
  for (let at = el.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}
