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

/** `a`'s box from inside `b`'s border: where a style's padding puts it. */
export async function inside(a: Locator, b: Locator) {
  const [inner, outer, border] = await Promise.all([
    a.boundingBox(),
    b.boundingBox(),
    b.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        top: Number.parseFloat(s.borderTopWidth),
        right: Number.parseFloat(s.borderRightWidth),
        bottom: Number.parseFloat(s.borderBottomWidth),
        left: Number.parseFloat(s.borderLeftWidth),
      };
    }),
  ]);
  return {
    top: round(inner!.y - outer!.y - border.top),
    right: round(outer!.x + outer!.width - border.right - (inner!.x + inner!.width)),
    bottom: round(outer!.y + outer!.height - border.bottom - (inner!.y + inner!.height)),
    left: round(inner!.x - outer!.x - border.left),
  };
}
