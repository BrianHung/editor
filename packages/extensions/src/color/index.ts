/**
 * Text and background colors, stored as written: a palette's name (`"red"`) or a CSS color
 * (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). Nothing here knows which names exist; a resolver turns a
 * value into what CSS draws, and a palette, if the app has one, gives each name its light and dark.
 */
export {
  type ColorAttrs,
  type ColorKind,
  type ColorResolver,
  matchPalette,
  type Palette,
  type PaletteEntry,
  type PaletteValue,
  paletteCSS,
  paletteLabel,
  type PastedColor,
  resolveColor,
} from "./values";
export {
  applyLastColor,
  backgroundOf,
  blockColorOf,
  color,
  type ColorOptions,
  colorOf,
  type PickedColor,
  recentColorsOf,
  rememberColor,
  setBackground,
  setBlockColor,
  setColor,
  toggleHighlight,
} from "./color";
