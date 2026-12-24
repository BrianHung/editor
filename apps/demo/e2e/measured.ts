import type { Locator } from "@playwright/test";

/**
 * A style's measured values, read back as the browser computes them: what DevTools shows for each
 * property, keyed by its name. `pseudo` reads a `::before` or `::after`.
 */
export function css(locator: Locator, props: string[], pseudo?: string): Promise<Record<string, string>> {
  return locator.evaluate(
    (el, [props, pseudo]) => {
      const style = getComputedStyle(el, pseudo);
      return Object.fromEntries(props.map((p) => [p, style.getPropertyValue(p)]));
    },
    [props, pseudo ?? null] as const,
  );
}

/** Rounded to a hundredth of a pixel, as the numbers a test pins are. */
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Where a list's text and to-do boxes land in an editor, from its edge: each item's first line (its
 * text's left edge and top) and each to-do's box. A nested list and a flat one with the same items
 * give the same answer where the two are drawn alike.
 */
export function listLayout(editor: Locator) {
  return editor.evaluate((root) => {
    const r = (n: number) => Math.round(n * 100) / 100;
    const edge = root.getBoundingClientRect();
    const firstLine = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects()[0]!;
    };
    const items = [...root.querySelectorAll("li > p:first-of-type, .list-content > p:first-child, [data-slot=checklist-text]")].map((p) => {
      const line = firstLine(p);
      return { text: p.textContent, x: r(line.x - edge.x), y: r(line.y - edge.y) };
    });
    const todos = [...root.querySelectorAll("[data-slot=checklist-box]")].map((box) => {
      const b = box.getBoundingClientRect();
      const s = getComputedStyle(box);
      const item = box.closest("[data-node=checklist_item], .prosemirror-flat-list")!;
      const text = item.querySelector("[data-slot=checklist-text], .list-content > p")!;
      const t = getComputedStyle(text);
      return {
        x: r(b.x - edge.x),
        size: `${r(b.width)}x${r(b.height)}`,
        radius: s.borderRadius,
        gap: r(firstLine(text).x - b.right),
        done: `${t.textDecorationLine} ${t.opacity}`,
      };
    });
    return { items, todos };
  });
}

/**
 * `a`'s box from inside `b`'s border: where a style's padding puts it. Both are read in one frame,
 * so a layout shift between two reads (a scroll into view, a font loading) can't split them.
 */
export async function inside(a: Locator, b: Locator) {
  const outerHandle = await b.elementHandle();
  if (!outerHandle) throw new Error("No element for the outer box");
  const { inner, outer, border } = await a.evaluate((el, other) => {
    const s = getComputedStyle(other);
    return {
      inner: el.getBoundingClientRect().toJSON() as DOMRect,
      outer: other.getBoundingClientRect().toJSON() as DOMRect,
      border: {
        top: Number.parseFloat(s.borderTopWidth),
        right: Number.parseFloat(s.borderRightWidth),
        bottom: Number.parseFloat(s.borderBottomWidth),
        left: Number.parseFloat(s.borderLeftWidth),
      },
    };
  }, outerHandle);
  await outerHandle.dispose();
  return {
    top: round(inner.y - outer.y - border.top),
    right: round(outer.x + outer.width - border.right - (inner.x + inner.width)),
    bottom: round(outer.y + outer.height - border.bottom - (inner.y + inner.height)),
    left: round(inner.x - outer.x - border.left),
  };
}

/**
 * The layers of an element's `box-shadow` that draw something. Tailwind's `shadow-none` leaves its
 * five composed layers in place, each transparent, so "no shadow" is no layer with a visible color
 * rather than the keyword `none`.
 */
export function visibleShadows(locator: Locator): Promise<string[]> {
  return locator.evaluate((el) => {
    const value = getComputedStyle(el).boxShadow;
    if (value === "none") return [];
    const layers = value.split(/,(?![^(]*\))/).map((layer) => layer.trim());
    const transparent = (layer: string) => /^transparent\b/.test(layer) || /^\w+\([^)]*(?:,\s*|\/\s*)0(?:\.0+)?\)/.test(layer);
    return layers.filter((layer) => !transparent(layer));
  });
}

/**
 * A color as it is painted: `prop` of the element drawn over the backgrounds under it, up to the
 * first opaque one, as `rgb(r, g, b)`. A look names its colors by variables at an alpha
 * (`bg-muted/16`), so a measured color is compared as it shows, not as it is written.
 */
export function painted(locator: Locator, prop = "background-color"): Promise<string> {
  return locator.evaluate((el, prop) => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const rgba = (css: string) => {
      if (!canvas) return [0, 0, 0, 0];
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = "#0000";
      canvas.fillStyle = css;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const layers = [rgba(getComputedStyle(el).getPropertyValue(prop))];
    for (let up = el.parentElement; up && (layers.at(-1)?.[3] ?? 0) < 255; up = up.parentElement) layers.push(rgba(getComputedStyle(up).backgroundColor));
    let [r, g, b] = rgba(getComputedStyle(document.body).backgroundColor);
    for (const [lr = 0, lg = 0, lb = 0, la = 0] of layers.reverse()) {
      const a = la / 255;
      [r, g, b] = [lr * a + r! * (1 - a), lg * a + g! * (1 - a), lb * a + b! * (1 - a)];
    }
    return `rgb(${Math.round(r!)}, ${Math.round(g!)}, ${Math.round(b!)})`;
  }, prop);
}

/** Whether two `rgb()` colors are within `tolerance` of each other on every channel. */
export function near(a: string, b: string, tolerance = 2): boolean {
  const channels = (c: string) => (c.match(/\d+/g) ?? []).slice(0, 3).map(Number);
  const [x, y] = [channels(a), channels(b)];
  return x.length === 3 && y.length === 3 && x.every((v, i) => Math.abs(v - (y[i] ?? 0)) <= tolerance);
}
