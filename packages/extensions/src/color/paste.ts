import type { Palette } from "./palette";
import type { ColorKind } from "./resolve";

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
 * Pasted colors as the nearest of `palette`'s names, by hue, using each entry's light value: Google
 * Docs' `#ff0000` is `red`, a pale yellow highlight is the `yellow` background. What reads as no
 * color at all is dropped: black, white or dark gray text, a white, black or transparent
 * background (black and white from a page in dark mode), and a hue further than `maxHueDistance`
 * degrees (default 40) from every entry's.
 *
 * `defineColor({ paste: matchPalette(palette) })`
 */
export function matchPalette(palette: Palette, { maxHueDistance = 40 }: { maxHueDistance?: number } = {}): PastedColor {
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
