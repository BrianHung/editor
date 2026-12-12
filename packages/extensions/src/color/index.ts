/**
 * Text and background colors, stored as written: a palette's name (`"red"`) or a CSS color
 * (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). Nothing here knows which names exist; a resolver turns a
 * value into what CSS draws, and a palette, if the app has one, gives each name its light and dark.
 */

import { defineMarks, defineNodeAttr, union } from "@editor-components/core";
import type { NodeType } from "prosemirror-model";
import { toggleBackground, toggleHighlight } from "./commands";
import { dropPastedColor, type PastedColor } from "./paste";
import { attrOf, CSS_PROPERTY, type ColorKind, type ColorResolver, colorDOMAttrs, resolveColor } from "./resolve";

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
export { type ColorAttrs, type ColorKind, type ColorResolver, resolveColor } from "./resolve";
export { colorSerializer } from "./serializer";

/** Options for `defineColor`. */
export interface ColorOptions {
  /** Turns a stored value into CSS. Default `resolveColor`: CSS colors as they are, names as `var(--editor-<kind>-<name>)`. */
  resolve?: ColorResolver;
  /**
   * What a color pasted as an inline style becomes. Default: dropped, since another app writes its
   * theme's colors on everything (Google Docs gives all text `color: #000000`). `matchPalette(palette)`
   * keeps the ones near a palette's colors, as their names. Colors copied from this editor keep their
   * stored values either way.
   */
  paste?: PastedColor;
  /** Block types that take a color and a background of their own too, such as `["paragraph", "heading"]`. Default none. */
  blocks?: readonly string[];
  /** The background `toggleHighlight` (⌘⇧H) gives, and a pasted `<mark>` has. Default `"yellow"`. */
  highlight?: string;
}

/**
 * Text and background colors: a `color` mark with `color` and `background` attributes, each a
 * palette's name or a CSS color, written as `data-color` and `data-background` with the resolved
 * `style`; a span, or a `<mark>` when it has a background. ⌘⇧H (`toggleHighlight`) toggles a background; `setColor`
 * and `setBackground` set either. With `blocks`, those blocks take the same two attributes
 * (`setBlockColor`). A pasted `<mark>` is a `highlight` background; other pasted colors go
 * through `paste`.
 */
export function defineColor({ resolve = resolveColor, paste = dropPastedColor, blocks = [], highlight = "yellow" }: ColorOptions = {}) {
  const nodeTypes = new Set(blocks);
  // A node attribute's toDOM sees only its value, so each attribute writes its own half of the style.
  const blockAttr = (kind: ColorKind) =>
    defineNodeAttr({
      type: (type: NodeType) => nodeTypes.has(type.name),
      attr: kind,
      default: null,
      validate: "string|null",
      toDOM: (value) => (typeof value === "string" ? colorDOMAttrs({ [kind]: value }, resolve) : null),
      parseDOM: (dom) => attrOf(dom, `data-${kind}`),
    });
  return union(
    defineMarks({
      color: {
        attrs: { color: { default: null, validate: "string|null" }, background: { default: null, validate: "string|null" } },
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
        toDOM: (mark) => [mark.attrs.background ? "mark" : "span", colorDOMAttrs(mark.attrs, resolve), 0],
      },
    }),
    nodeTypes.size ? union(blockAttr("color"), blockAttr("background")) : union(),
    toggleHighlight.handler(toggleBackground(highlight)),
  );
}
