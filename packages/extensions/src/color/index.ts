/**
 * Text and background colors, stored as written: a palette's name (`"red"`) or a CSS color
 * (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). Nothing here knows which names exist; a resolver turns a
 * value into what CSS draws, and a palette, if the app has one, gives each name its light and dark.
 */
export type { ColorAttrs, ColorKind, ColorResolver, Palette, PaletteEntry, PaletteValue, PastedColorResolver } from "./values";
export { resolveColor } from "./values";
export { color, type ColorOptions, type PickedColor } from "./color";
