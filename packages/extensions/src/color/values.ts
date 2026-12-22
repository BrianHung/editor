import { attrsReader } from "@editor-components/core";
import { type AttributeSpec, DOMSerializer, type Schema } from "prosemirror-model";
import { addAttrs } from "@editor-components/core/internal";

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

/** What a palette gives a name: one color, or one for each scheme. */
export type PaletteValue = string | { light: string; dark: string };

/** One of a palette's colors: what it gives text and backgrounds, and what a menu calls it. */
export interface PaletteEntry {
  /** What a menu says. Default the name, capitalized. */
  label?: string | undefined;
  color?: PaletteValue | undefined;
  background?: PaletteValue | undefined;
}

/** Named colors, in the order a menu lists them: `{ red: { color: "#e03e3e", background: { light: "#fdebec", dark: "#522e2a" } } }`. */
export type Palette = Readonly<Record<string, PaletteEntry>>;

/** A palette entry's label: its own, or its name capitalized. */
export const paletteLabel = (palette: Palette, name: string) =>
  (Object.hasOwn(palette, name) ? palette[name]?.label : undefined) ?? name.charAt(0).toUpperCase() + name.slice(1);

const cssValue = (value: PaletteValue) => (typeof value === "string" ? value : `light-dark(${value.light}, ${value.dark})`);

/**
 * A palette as CSS: `--editor-color-<name>` and `--editor-background-<name>` on `selector` (default
 * `:where(:root)`), each `light-dark()` where it has two, so the `color-scheme` of where it is drawn
 * picks one. Put it in a `<style>`, or a stylesheet at build time.
 */
export function paletteCSS(palette: Palette, selector = ":where(:root)"): string {
  const lines: string[] = [];
  for (const [name, entry] of Object.entries(palette)) {
    for (const kind of KINDS) {
      const value = entry[kind];
      if (value !== undefined) lines.push(`  --editor-${kind}-${name}: ${cssValue(value)};`);
    }
  }
  return `${selector} {\n${lines.join("\n")}\n}\n`;
}

/**
 * What a color pasted from another app (an inline `color` or `background-color`, as Google Docs, Word
 * and copied web pages write them) is stored as: a palette's name, a CSS color, or null to drop it.
 */
export type PastedColor = (css: string, kind: ColorKind) => string | null;

/** A color as red, green and blue from 0 to 255, or null for one that isn't a hex or `rgb()`, or is transparent. */
function parseRGB(css: string): [number, number, number] | null {
  const value = css.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(value)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join("") : hex;
    if (full.length === 8 && full.endsWith("00")) return null;
    const byte = (i: number) => Number.parseInt(full.slice(i, i + 2), 16);
    return [byte(0), byte(2), byte(4)];
  }
  const fn = /^rgba?\(([^)]*)\)$/.exec(value)?.[1];
  if (!fn) return null;
  const parts = fn.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const alpha = parts[3];
  if (alpha !== undefined && Number.parseFloat(alpha) === 0) return null;
  const channel = (part: string) => (part.endsWith("%") ? (Number.parseFloat(part) * 255) / 100 : Number.parseFloat(part));
  const [r = "", g = "", b = ""] = parts;
  const rgb: [number, number, number] = [channel(r), channel(g), channel(b)];
  return rgb.every((c) => Number.isFinite(c)) ? rgb : null;
}

/** Hue in degrees, saturation and lightness from 0 to 1. */
function toHSL([r, g, b]: [number, number, number]): [number, number, number] {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

/** Below this saturation a color counts as a gray. */
const GRAY = 0.12;

/**
 * Below this colorfulness (the spread of its channels, 0 to 1) text counts as gray: body text is
 * often a dark slate like Word's `#515870`, saturated by HSL's measure but not to the eye.
 */
const GRAY_TEXT = 0.15;

/**
 * Pasted colors as the nearest of `palette`'s names by hue, dropping what reads as no color and any
 * hue further than `maxHueDistance` degrees (40) from every entry's.
 */
export function matchPalette(palette: Palette, { maxHueDistance = 40 }: { maxHueDistance?: number | undefined } = {}): PastedColor {
  const entries = (kind: ColorKind) =>
    Object.entries(palette).flatMap(([name, entry]) => {
      const value = entry[kind];
      const rgb = value === undefined ? null : parseRGB(typeof value === "string" ? value : value.light);
      return rgb ? [{ name, hsl: toHSL(rgb) }] : [];
    });
  const byKind = { color: entries("color"), background: entries("background") };
  return (css, kind) => {
    const rgb = parseRGB(css);
    if (!rgb) return null;
    const [h, s, l] = toHSL(rgb);
    const candidates = byKind[kind];
    const chroma = (Math.max(...rgb) - Math.min(...rgb)) / 255;
    // Text nearly white or a background nearly black was copied from a dark page; on a light one it's no color.
    if (kind === "color" ? l > 0.85 : l < 0.3) return null;
    if (s < GRAY || (kind === "color" && chroma < GRAY_TEXT)) {
      // Text near black and backgrounds near white are the source's defaults, not a choice.
      if (kind === "color" ? l < 0.45 : l > 0.9) return null;
      const grays = candidates.filter((c) => c.hsl[1] < 0.25);
      return grays.sort((a, b) => a.hsl[1] - b.hsl[1])[0]?.name ?? null;
    }
    let best: { name: string; distance: number } | null = null;
    for (const { name, hsl } of candidates) {
      if (hsl[1] < GRAY) continue;
      const hue = Math.min(Math.abs(h - hsl[0]), 360 - Math.abs(h - hsl[0]));
      if (hue > maxHueDistance) continue;
      // Hue decides; saturation and lightness only part close ones.
      const distance = hue / 20 + (Math.abs(s - hsl[1]) + Math.abs(l - hsl[2])) / 2;
      if (!best || distance < best.distance) best = { name, distance };
    }
    return best?.name ?? null;
  };
}

/** Pasted colors are dropped: another app's colors are its own theme's. */
export const dropPastedColor: PastedColor = () => null;

/** A resolver that writes out `palette`'s colors for one scheme, for HTML read without the palette's CSS. CSS colors pass through. */
const paletteResolver =
  (palette: Palette, scheme: "light" | "dark"): ColorResolver =>
  (value, kind) => {
    if (isCSSColor(value)) return value;
    const entry = Object.hasOwn(palette, value) ? palette[value]?.[kind] : undefined;
    return entry === undefined ? undefined : typeof entry === "string" ? entry : entry[scheme];
  };

export function colorSerializer(schema: Schema, colors: ColorResolver | { palette: Palette; scheme: "light" | "dark" }): DOMSerializer {
  const resolve = typeof colors === "function" ? colors : paletteResolver(colors.palette, colors.scheme);
  const base = DOMSerializer.fromSchema(schema);
  const nodes = { ...base.nodes };
  // A block's colors are written by its own toDOM with the editor's resolver: it writes the block
  // without them, and they are added with this one.
  for (const [name, type] of Object.entries(schema.nodes)) {
    const write = base.nodes[name];
    const attrs = type.spec.attrs;
    if (!write || !attrs || !KINDS.every((kind) => kind in attrs)) continue;
    nodes[name] = (node) => {
      const colors = colorAttrsOf(node);
      if (!colors.color && !colors.background) return write(node);
      const plain = node.type.create({ ...node.attrs, color: null, background: null }, node.content, node.marks);
      return addAttrs(write(plain), colorDOMAttrs(colors, resolve));
    };
  }
  const marks = { ...base.marks };
  if (schema.marks.color)
    marks.color = (mark) => {
      const colors = colorAttrsOf(mark);
      return [colors.background ? "mark" : "span", colorDOMAttrs(colors, resolve), 0];
    };
  return new DOMSerializer(nodes, marks);
}
