import { type Palette, color } from "@editor-components/extensions/color";
import type { ComponentProps } from "react";

/**
 * Nine colors for text and backgrounds, light and dark: what `ColorMenu` lists and documents store by
 * name. Each text color reads at 4.5:1 on the default background. Edit it, or pass your own.
 */
export const palette: Palette = {
  gray: { color: { light: "#6b7280", dark: "#9ca3af" }, background: { light: "#f1f1ef", dark: "rgb(255 255 255 / 0.1)" } },
  brown: { color: { light: "#8a5a3b", dark: "#c49a78" }, background: { light: "#f4eeee", dark: "rgb(140 100 70 / 0.35)" } },
  orange: { color: { light: "#c2410c", dark: "#fb923c" }, background: { light: "#fbecdd", dark: "rgb(234 88 12 / 0.3)" } },
  yellow: { color: { light: "#a16207", dark: "#facc15" }, background: { light: "#fbf3db", dark: "rgb(202 138 4 / 0.3)" } },
  green: { color: { light: "#15803d", dark: "#4ade80" }, background: { light: "#edf3ec", dark: "rgb(22 163 74 / 0.3)" } },
  blue: { color: { light: "#1d4ed8", dark: "#60a5fa" }, background: { light: "#e7f3f8", dark: "rgb(37 99 235 / 0.3)" } },
  purple: { color: { light: "#7e22ce", dark: "#c084fc" }, background: { light: "#f6f3f9", dark: "rgb(147 51 234 / 0.3)" } },
  pink: { color: { light: "#be185d", dark: "#f472b6" }, background: { light: "#faf1f5", dark: "rgb(219 39 119 / 0.3)" } },
  red: { color: { light: "#b91c1c", dark: "#f87171" }, background: { light: "#fdebec", dark: "rgb(220 38 38 / 0.3)" } },
};

/**
 * A palette's CSS variables, `--editor-color-<name>` and `--editor-background-<name>`, on `selector`
 * (the whole page by default). Render it once, where colored text is shown, editable or not.
 */
export function PaletteStyle({
  palette: colors = palette,
  selector,
  ...props
}: Omit<ComponentProps<"style">, "children"> & {
  /** The colors to write. Default `palette`, above. */
  palette?: Palette | undefined;
  /** Where the variables are set. Default `:where(:root)`, the whole page. */
  selector?: string | undefined;
}) {
  return (
    <style data-slot="color-palette" {...props}>
      {color.paletteCSS(colors, selector)}
    </style>
  );
}
