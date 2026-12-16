import { KINDS } from "./resolve";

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
