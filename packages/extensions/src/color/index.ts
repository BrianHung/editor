/**
 * Text and background colors, stored as written: a palette's name (`"red"`) or a CSS color
 * (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). Nothing here knows which names exist; a resolver turns a
 * value into what CSS draws, and a palette, if the app has one, gives each name its light and dark.
 */
export {
  backgroundOf,
  blockColorOf,
  colorOf,
  setBackground,
  setBlockColor,
  setColor,
  toggleBackground,
  toggleHighlight,
} from "./commands";
export { type Palette, type PaletteEntry, type PaletteValue, paletteCSS, paletteLabel } from "./palette";
export { matchPalette, type PastedColor } from "./paste";
export { applyLastColor, type PickedColor, recentColorsOf, rememberColor } from "./recent";
export { type ColorAttrs, colorAttrsOf, type ColorKind, type ColorResolver, resolveColor } from "./resolve";
export { colorSerializer } from "./serializer";
export { type ColorOptions, color } from "./color";
