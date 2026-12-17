/**
 * Text and background colors, stored as written: a palette's name (`"red"`) or a CSS color
 * (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). Nothing here knows which names exist; a resolver turns a
 * value into what CSS draws, and a palette, if the app has one, gives each name its light and dark.
 */

import { markSpecs, nodeAttr, plugins, union } from "@editor-components/core";
import type { NodeType } from "prosemirror-model";
import { toggleBackground, toggleHighlight } from "./commands";
import { dropPastedColor, type PastedColor } from "./paste";
import { colorMarkdown } from "./markdown";
import { recentColors } from "./recent";
import { attrOf, colorAttrs, colorAttrsOf, CSS_PROPERTY, type ColorKind, type ColorResolver, colorDOMAttrs, resolveColor } from "./resolve";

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

/** Options for `color`. */
export interface ColorOptions {
  /** Turns a stored value into CSS. Default `resolveColor`: CSS colors as they are, names as `var(--editor-<kind>-<name>)`. */
  resolve?: ColorResolver | undefined;
  /**
   * What a color pasted as an inline style becomes. Default: dropped, since another app writes its
   * theme's colors on everything (Google Docs gives all text `color: #000000`). `matchPalette(palette)`
   * keeps the ones near a palette's colors, as their names. Colors copied from this editor keep their
   * stored values either way.
   */
  paste?: PastedColor | undefined;
  /** Block types that take a color and a background of their own too, such as `["paragraph", "heading"]`. Default none. */
  blocks?: readonly string[] | undefined;
  /** The background `toggleHighlight` (⌘⇧H) gives, and a pasted `<mark>` has. Default `"yellow"`. */
  highlight?: string | undefined;
}

/**
 * Text and background colors: a `color` mark with `color` and `background` attributes, each a
 * palette's name or a CSS color, and the same attributes on `blocks`; and the colors picked lately
 * (`rememberColor`, `recentColorsOf`).
 */
export function color({ resolve = resolveColor, paste = dropPastedColor, blocks = [], highlight = "yellow" }: ColorOptions = {}) {
  const nodeTypes = new Set(blocks);
  // A node attribute's toDOM sees only its value, so each attribute writes its own half of the style.
  const blockAttr = (kind: ColorKind) =>
    nodeAttr.of({
      type: (type: NodeType) => nodeTypes.has(type.name),
      attr: kind,
      default: null,
      validate: "string|null",
      toDOM: (value) => (typeof value === "string" ? colorDOMAttrs({ [kind]: value }, resolve) : null),
      parseDOM: (dom) => attrOf(dom, `data-${kind}`),
    });
  return union(
    markSpecs.of({
      color: {
        attrs: colorAttrs,
        parseDOM: [
          {
            tag: "span[data-color], span[data-background]",
            getAttrs: (dom) => ({ color: attrOf(dom, "data-color"), background: attrOf(dom, "data-background") }),
          },
          // A `<mark>` from elsewhere is a highlight.
          { tag: "mark", getAttrs: (dom) => ({ color: attrOf(dom, "data-color"), background: attrOf(dom, "data-background") ?? highlight }) },
          // Inline styles from other apps, as `paste` maps them; before the rules for the element itself.
          {
            tag: "[style]",
            priority: 60,
            consuming: false,
            getAttrs: (dom) => {
              if (dom.hasAttribute("data-color") || dom.hasAttribute("data-background")) return false;
              const read = (kind: ColorKind) => {
                const css = dom.style.getPropertyValue(CSS_PROPERTY[kind]);
                return css ? paste(css, kind) : null;
              };
              const attrs = { color: read("color"), background: read("background") };
              return attrs.color || attrs.background ? attrs : false;
            },
          },
        ],
        toDOM: (mark) => {
          const colors = colorAttrsOf(mark);
          return [colors.background ? "mark" : "span", colorDOMAttrs(colors, resolve), 0];
        },
      },
    }),
    nodeTypes.size ? union(blockAttr("color"), blockAttr("background")) : union(),
    toggleHighlight.handler(toggleBackground(highlight)),
    plugins.of(recentColors),
    color.markdown({ highlight }),
  );
}

/** Colors as the HTML the mark writes: `<span data-color="red">`, `<mark data-background="yellow">`. */
color.markdown = colorMarkdown;
