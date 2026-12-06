import type { Palette } from "@editor-components/extensions/color";

/** Notion's colors, measured in its color menus: the text colors are the same in both modes, the backgrounds are not. */
export const palette: Palette = {
  gray: { color: "rgb(125 122 117)", background: { light: "rgb(240 239 237)", dark: "rgb(56 56 54)" } },
  brown: { color: "rgb(159 118 90)", background: { light: "rgb(245 237 233)", dark: "rgb(69 54 45)" } },
  orange: { color: "rgb(210 123 45)", background: { light: "rgb(251 235 222)", dark: "rgb(83 54 31)" } },
  yellow: { color: "rgb(203 148 52)", background: { light: "rgb(249 243 220)", dark: "rgb(80 68 37)" } },
  green: { color: "rgb(80 148 110)", background: { light: "rgb(232 241 236)", dark: "rgb(38 61 48)" } },
  blue: { color: "rgb(56 125 201)", background: { light: "rgb(229 242 252)", dark: "rgb(35 56 80)" } },
  purple: { color: "rgb(154 107 180)", background: { light: "rgb(243 235 249)", dark: "rgb(60 45 71)" } },
  pink: { color: "rgb(193 76 138)", background: { light: "rgb(250 233 241)", dark: "rgb(78 43 60)" } },
  red: { color: "rgb(207 81 72)", background: { light: "rgb(252 233 231)", dark: "rgb(80 44 41)" } },
};
