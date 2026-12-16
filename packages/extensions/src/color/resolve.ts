import { attrsReader } from "@editor-components/core";
import type { AttributeSpec } from "prosemirror-model";
/** Which of the two a value colors. */
export type ColorKind = "color" | "background";

/** Turns a stored value into a CSS color, or undefined to draw nothing for it. */
export type ColorResolver = (value: string, kind: ColorKind) => string | undefined;

/** Characters a CSS color can have and a declaration can't be broken out of with. */
export const SAFE = /^[\w\s#(),.%/+-]+$/;

/** Whether `value` is a CSS color written out (a hex, or a function such as `rgb()` or `var()`), rather than a palette's name. */
export const isCSSColor = (value: string): boolean =>
  SAFE.test(value) &&
  !/url\(/i.test(value) &&
  (/^#[0-9a-f]{3,8}$/i.test(value) || /^[a-z-]+\(.*\)$/i.test(value) || /^(transparent|currentcolor)$/i.test(value));

/** A palette's name: letters, digits and dashes. */
const isName = (value: string) => /^[a-z0-9-]+$/i.test(value);

/**
 * The default resolver: a CSS color as it is, and a name as `var(--editor-color-<name>)` or
 * `var(--editor-background-<name>)`, which the app's palette sets. A CSS keyword such as `red` is a
 * name; write a raw color as a hex or a function.
 */
export const resolveColor: ColorResolver = (value, kind) => (isCSSColor(value) ? value : isName(value) ? `var(--editor-${kind}-${value})` : undefined);

export const colorAttrs = {
  color: { default: null, validate: "string|null" },
  background: { default: null, validate: "string|null" },
} as const satisfies Record<ColorKind, AttributeSpec>;

/** The `color` and `background` of a color mark, or of a block that takes them (`defineColor`'s `blocks`). */
export const colorAttrsOf = attrsReader(colorAttrs);

/** A color's two attributes, as text and blocks hold them. */
export interface ColorAttrs {
  color: string | null;
  background: string | null;
}

export const KINDS: readonly ColorKind[] = ["color", "background"];
export const CSS_PROPERTY: Record<ColorKind, string> = { color: "color", background: "background-color" };

/** `data-color`, `data-background` and the resolved `style` for an element. */
export function colorDOMAttrs(attrs: Partial<ColorAttrs>, resolve: ColorResolver): Record<string, string> {
  const out: Record<string, string> = {};
  const style: string[] = [];
  for (const kind of KINDS) {
    const value = attrs[kind];
    if (typeof value !== "string" || !value) continue;
    out[`data-${kind}`] = value;
    const css = resolve(value, kind);
    if (css && SAFE.test(css)) style.push(`${CSS_PROPERTY[kind]}: ${css}`);
  }
  if (style.length) out.style = style.join("; ");
  return out;
}

export const attrOf = (dom: HTMLElement, name: string) => dom.getAttribute(name) || null;
