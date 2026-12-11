/*
 * Small helpers that more than one package needs and that know nothing of ProseMirror.
 */

/**
 * 12 random hex characters: an id that two people making one at once never share. Made with
 * `getRandomValues`, which, unlike `randomUUID`, works on plain-http pages too.
 */
export const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * The nearest element above `el` that scrolls it up and down (its `overflow-y` is `auto`, `scroll` or
 * `overlay`), or null when only the page does. With `scrolling`, only one whose content is taller than
 * it, so one that could scroll but has nothing to scroll is passed over for the page.
 */
export function scrollerOf(el: Element, scrolling = false): HTMLElement | null {
  const win = el.ownerDocument.defaultView;
  for (let at = el.parentElement; win && at && at !== at.ownerDocument.documentElement; at = at.parentElement) {
    const { overflowY } = win.getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && (!scrolling || at.scrollHeight > at.clientHeight)) return at;
  }
  return null;
}
