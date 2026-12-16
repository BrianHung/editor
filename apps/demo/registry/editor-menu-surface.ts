"use client";

import { useEffect, useState } from "react";

/**
 * An option's row: shared with the suggestion menus, so `/`, `@` and `+` line up. The pointer's
 * highlight is --editor-menu-hover, the keys' --editor-menu-highlight (`:focus-visible` in a Base UI
 * menu, `data-keys` on a filtered one, `data-focus-visible` in a completion list); they are the same
 * unless a style tells them apart. The keys' row also has --editor-menu-highlight-ring, a box-shadow
 * (unset, none): in a Base UI menu while it is `:focus-visible`, and in a filtered menu or a
 * completion list once an arrow key has moved the highlight (`data-arrowed` on the list, gone while
 * the pointer holds it); in a completion list, --editor-menu-focus-ring (unset, none) whenever the keys
 * highlight the row, arrows or not.
 */
export const menuItem =
  "group/item flex min-h-(--editor-menu-item-height) cursor-default select-none items-center gap-(--editor-menu-item-gap) rounded-editor-menu-item px-(--editor-menu-item-padding-x) py-[var(--editor-menu-item-padding-y,4px)] text-(length:--editor-menu-font-size) leading-(--editor-menu-line-height) outline-none data-disabled:opacity-50 data-highlighted:bg-editor-menu-hover data-highlighted:text-editor-menu-hover-foreground data-highlighted:focus-visible:bg-editor-menu-highlight data-highlighted:focus-visible:text-editor-menu-highlight-foreground data-highlighted:focus-visible:[box-shadow:var(--editor-menu-highlight-ring,none)] data-highlighted:data-focus-visible:bg-editor-menu-highlight data-highlighted:data-focus-visible:text-editor-menu-highlight-foreground data-highlighted:data-focus-visible:[box-shadow:var(--editor-menu-focus-ring,none)] in-data-arrowed:data-highlighted:data-focus-visible:[box-shadow:var(--editor-menu-highlight-ring,var(--editor-menu-focus-ring,none))] in-data-keys:data-highlighted:bg-editor-menu-highlight in-data-keys:data-highlighted:text-editor-menu-highlight-foreground in-data-arrowed:data-highlighted:[box-shadow:var(--editor-menu-highlight-ring,none)] data-popup-open:bg-editor-menu-hover";

/** A muted part of a row (shortcut, chevron), in --editor-menu-highlight-muted while the keys highlight it. */
export const highlightedMuted =
  "group-focus-visible/item:text-editor-menu-highlight-muted group-data-focus-visible/item:text-editor-menu-highlight-muted in-data-keys:group-data-highlighted/item:text-editor-menu-highlight-muted";

/**
 * A length token's value in pixels where `element` sits, or `fallback`: the gap a style puts between
 * a trigger's chip and its menu (`--editor-menu-trigger-gap`), a menu's offset from its button.
 */
export function tokenPx(element: Element | null | undefined, token: string, fallback: number): number {
  if (!element) return fallback;
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(token));
  return Number.isNaN(value) ? fallback : value;
}

/** A fade's eased ramp, as fractions of its length and the opacity there. */
const EASED_RAMP = [
  [0.15, 0.05],
  [0.3, 0.15],
  [0.45, 0.3],
  [0.6, 0.5],
  [0.75, 0.7],
  [0.87, 0.85],
] as const;

/**
 * Fades a scrolling menu's top and bottom where there is more to scroll, as the style says:
 * --editor-menu-scroll-fade is the fade's length (none at 0, the default); --editor-menu-scroll-fade-mode
 * `edge` (each fade grows over the first length of scroll from its end) or `progress` (they trade off
 * along the whole scroll); --editor-menu-scroll-fade-curve `linear` or `ease`.
 */
export function scrollFade(el: HTMLElement) {
  const style = getComputedStyle(el);
  const size = Number.parseFloat(style.getPropertyValue("--editor-menu-scroll-fade")) || 0;
  const range = el.scrollHeight - el.clientHeight;
  if (size <= 0 || range < 1) {
    el.style.maskImage = "";
    return;
  }
  const at = Math.min(Math.max(el.scrollTop, 0), range);
  const progress = style.getPropertyValue("--editor-menu-scroll-fade-mode").trim() === "progress";
  const top = progress ? (size * at) / range : Math.min(at, size);
  const bottom = progress ? size * (1 - at / range) : Math.min(range - at, size);
  const ramp = style.getPropertyValue("--editor-menu-scroll-fade-curve").trim() === "ease" ? EASED_RAMP : [];
  const opening = ramp.map(([f, alpha]) => `rgb(0 0 0 / ${alpha}) ${top * f}px`);
  const closing = ramp.map(([f, alpha]) => `rgb(0 0 0 / ${alpha}) calc(100% - ${bottom * f}px)`).reverse();
  const stops = ["transparent", ...opening, `#000 ${top}px`, `#000 calc(100% - ${bottom}px)`, ...closing, "transparent"];
  el.style.maskImage = `linear-gradient(to bottom, ${stops.join(", ")})`;
}

/**
 * A ref for a menu that scrolls, fading its edges by `scrollFade` as it scrolls, resizes and changes.
 * `list` finds the element that scrolls inside it, when that isn't the menu itself.
 */
export function useScrollFade(list?: (menu: HTMLElement) => HTMLElement | null) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!menu) return;
    const update = () => {
      const el = list ? list(menu) : menu;
      if (el) scrollFade(el);
    };
    update();
    const resized = new ResizeObserver(update);
    resized.observe(menu);
    const changed = new MutationObserver(update);
    changed.observe(menu, { childList: true, subtree: true });
    // Scrolling doesn't bubble; the menu hears its list's while capturing.
    menu.addEventListener("scroll", update, { capture: true, passive: true });
    return () => {
      resized.disconnect();
      changed.disconnect();
      menu.removeEventListener("scroll", update, { capture: true });
    };
  }, [menu, list]);
  return setMenu;
}

/** The menu's surface, for menus and other popups that should look like one. */
export const menuSurface =
  "font-editor rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) font-(--editor-menu-font-weight) text-editor-menu-foreground shadow-editor-menu outline-none";

/**
 * How a menu opens, by the --editor-menu-duration, -easing and -scale tokens: a fade from a slight
 * scale by default, at once where a style sets 0ms. A list the text opens (`/`, `@`) goes at once, as
 * its rows go with the query.
 */
export const menuEnter =
  "origin-[var(--editor-menu-origin,var(--transform-origin))] transition-[opacity,scale] duration-(--editor-menu-duration) ease-(--editor-menu-easing) data-starting-style:scale-(--editor-menu-scale) data-starting-style:opacity-0 motion-reduce:transition-none";

/** How a menu opens and closes: `menuEnter`, then the same back over --editor-menu-exit-duration. */
export const menuMotion = `${menuEnter} data-ending-style:scale-(--editor-menu-scale) data-ending-style:opacity-0 data-ending-style:duration-(--editor-menu-exit-duration)`;
