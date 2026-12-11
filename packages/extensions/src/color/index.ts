import { defineCommand, defineMarks, defineNodeAttr, Priority, union } from "@editor-components/core";
import { type DOMOutputSpec, DOMSerializer, type Mark, type MarkType, type NodeType, type Schema } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";

/**
 * Text and background colors, stored as written: a palette's name (`"red"`) or a CSS color
 * (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). Nothing here knows which names exist; a resolver turns a
 * value into what CSS draws, and a palette, if the app has one, gives each name its light and dark.
 */

/** Which of the two a value colors. */
export type ColorKind = "color" | "background";

/** Turns a stored value into a CSS color, or undefined to draw nothing for it. */
export type ColorResolver = (value: string, kind: ColorKind) => string | undefined;

/** Characters a CSS color can have and a declaration can't be broken out of with. */
const SAFE = /^[\w\s#(),.%/+-]+$/;

/** Whether `value` is a CSS color written out (a hex, or a function such as `rgb()` or `var()`), rather than a palette's name. */
const isCSSColor = (value: string): boolean =>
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

/** A color's two attributes, as text and blocks hold them. */
export interface ColorAttrs {
  color: string | null;
  background: string | null;
}

const KINDS: readonly ColorKind[] = ["color", "background"];
const CSS_PROPERTY: Record<ColorKind, string> = { color: "color", background: "background-color" };

/** `data-color`, `data-background` and the resolved `style` for an element. */
function colorDOMAttrs(attrs: Partial<ColorAttrs>, resolve: ColorResolver): Record<string, string> {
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

const attrOf = (dom: HTMLElement, name: string) => dom.getAttribute(name) || null;

/** Set `kind` on the selection's text, keeping the other, or take it off with null; with a cursor, on what is typed next. */
const setMarkColor =
  (kind: ColorKind, value: string | null): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.color;
    if (!type) return false;
    const next = (mark: Mark | undefined) => {
      const attrs = { color: null, background: null, ...mark?.attrs, [kind]: value };
      return attrs.color || attrs.background ? type.create(attrs) : null;
    };
    const { empty, $from, ranges } = state.selection;
    if (dispatch) {
      const tr = state.tr;
      if (empty) {
        const mark = next(type.isInSet(state.storedMarks ?? $from.marks()) ?? undefined);
        tr.removeStoredMark(type);
        if (mark) tr.addStoredMark(mark);
      } else {
        for (const { $from, $to } of ranges) {
          // Each run keeps its own other color.
          state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
            if (!node.isInline) return true;
            const from = Math.max(pos, $from.pos);
            const to = Math.min(pos + node.nodeSize, $to.pos);
            const mark = next(type.isInSet(node.marks) ?? undefined);
            tr.removeMark(from, to, type);
            if (mark) tr.addMark(from, to, mark);
            return false;
          });
        }
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** The selection's `kind`: the one at the cursor, or the one all of it shares; null when none or mixed. */
function markColorOf(state: EditorState, kind: ColorKind, type: MarkType | undefined): string | null {
  if (!type) return null;
  const { empty, $from, from, to } = state.selection;
  if (empty) return type.isInSet(state.storedMarks ?? $from.marks())?.attrs[kind] ?? null;
  let found: string | null | undefined;
  state.doc.nodesBetween(from, to, (node) => {
    if (!node.isText || found === null) return;
    const value: string | null = type.isInSet(node.marks)?.attrs[kind] ?? null;
    found = found === undefined || found === value ? value : null;
  });
  return found ?? null;
}

/** Color the selected text: a palette's name or a CSS color; null takes it off. */
export const setColor = (value: string | null) => setMarkColor("color", value);
/** Give the selected text a background: a palette's name or a CSS color; null takes it off. */
export const setBackground = (value: string | null) => setMarkColor("background", value);
/** The selected text's color as stored, or null when it has none or a mix. */
export const colorOf = (state: EditorState) => markColorOf(state, "color", state.schema.marks.color);
/** The selected text's background as stored, or null when it has none or a mix. */
export const backgroundOf = (state: EditorState) => markColorOf(state, "background", state.schema.marks.color);

/** Give the selection the background `value`, or take it off when all of it has one. */
export const toggleBackground =
  (value: string): Command =>
  (state, dispatch) =>
    setBackground(backgroundOf(state) ? null : value)(state, dispatch);

/** Color the selected blocks that take colors (`defineColor({ blocks })`): `{ color }`, `{ background }` or both; null takes one off. */
export const setBlockColor =
  (attrs: Partial<ColorAttrs>): Command =>
  (state, dispatch) => {
    const { from, to } = state.selection;
    const blocks: number[] = [];
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!("color" in node.attrs && "background" in node.attrs)) return true;
      blocks.push(pos);
      return false;
    });
    if (!blocks.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const pos of blocks) {
        const node = state.doc.nodeAt(pos);
        for (const kind of KINDS) if (node && kind in attrs && node.attrs[kind] !== attrs[kind]) tr.setNodeAttribute(pos, kind, attrs[kind] ?? null);
      }
      dispatch(tr);
    }
    return true;
  };

/** The colors of the innermost block at the selection's start that takes them, or nulls. */
export function blockColorOf(state: EditorState): ColorAttrs {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const { attrs } = $from.node(depth);
    if ("color" in attrs && "background" in attrs) return { color: attrs.color ?? null, background: attrs.background ?? null };
  }
  return { color: null, background: null };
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
const dropPastedColor: PastedColor = () => null;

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
  /** The background `toggleHighlight` (⌘⇧H) gives. Default `"yellow"`. */
  highlight?: string;
}

/**
 * Toggle a background on the selection, `defineColor`'s `highlight` (`toggleBackground(highlight)`):
 * ⌘⇧H. Move it with `toggleHighlight.bind(keys)`, or take it off with `toggleHighlight.bind([])`.
 */
export const toggleHighlight = defineCommand({ name: "toggleHighlight", keys: ["Mod-Shift-h"], priority: Priority.default });

/**
 * Text and background colors: a `color` mark with `color` and `background` attributes, each a
 * palette's name or a CSS color, written as `data-color` and `data-background` with the resolved
 * `style`; a span, or a `<mark>` when it has a background. ⌘⇧H (`toggleHighlight`) toggles a background; `setColor`
 * and `setBackground` set either. With `blocks`, those blocks take the same two attributes
 * (`setBlockColor`). A pasted `<mark>` is a yellow background; other pasted colors go through
 * `paste`.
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
          // A `<mark>` from elsewhere is a yellow background.
          { tag: "mark", getAttrs: (dom) => ({ color: attrOf(dom, "data-color"), background: attrOf(dom, "data-background") ?? "yellow" }) },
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

/** What a palette gives a name: one color, or one for each scheme. */
export type PaletteValue = string | { light: string; dark: string };

/** One of a palette's colors: what it gives text and backgrounds, and what a menu calls it. */
export interface PaletteEntry {
  /** What a menu says. Default the name, capitalized. */
  label?: string;
  color?: PaletteValue;
  background?: PaletteValue;
}

/** Named colors, in the order a menu lists them: `{ red: { color: "#e03e3e", background: { light: "#fdebec", dark: "#522e2a" } } }`. */
export type Palette = Readonly<Record<string, PaletteEntry>>;

/** A palette entry's label: its own, or its name capitalized. */
export const paletteLabel = (palette: Palette, name: string) => palette[name]?.label ?? name.charAt(0).toUpperCase() + name.slice(1);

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

/** A resolver that writes out `palette`'s colors for one scheme, for HTML read without the palette's CSS. CSS colors pass through. */
const paletteResolver =
  (palette: Palette, scheme: "light" | "dark"): ColorResolver =>
  (value, kind) => {
    if (isCSSColor(value)) return value;
    const entry = palette[value]?.[kind];
    return entry === undefined ? undefined : typeof entry === "string" ? entry : entry[scheme];
  };

/**
 * A serializer that writes colors with their values inline, for HTML read outside the editor (an
 * email, a feed): `getHTML(doc, { serializer: colorSerializer(doc.type.schema, { palette, scheme: "light" }) })`.
 * Give it a palette and a scheme, or a resolver of your own.
 */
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
      if (!node.attrs.color && !node.attrs.background) return write(node);
      const plain = node.type.create({ ...node.attrs, color: null, background: null }, node.content, node.marks);
      return withAttrs(write(plain), colorDOMAttrs(node.attrs, resolve));
    };
  }
  const marks = { ...base.marks };
  if (schema.marks.color) marks.color = (mark) => [mark.attrs.background ? "mark" : "span", colorDOMAttrs(mark.attrs, resolve), 0];
  return new DOMSerializer(nodes, marks);
}

/** A DOMOutputSpec array's attributes object, second in it: not a child spec or a DOM node. */
const isAttrs = (value: unknown): value is Record<string, string> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && !("nodeType" in value);

/** `spec` with `attrs` on its outer element, a style after the one it has. */
function withAttrs(spec: DOMOutputSpec, attrs: Record<string, string>): DOMOutputSpec {
  const join = (key: string, before: string | null | undefined, value: string) => (key === "style" && before ? `${before}; ${value}` : value);
  if (Array.isArray(spec)) {
    const [tag, second, ...rest] = spec;
    const own = isAttrs(second) ? second : null;
    const merged: Record<string, string> = { ...own };
    for (const [key, value] of Object.entries(attrs)) merged[key] = join(key, merged[key], value);
    return own ? [tag, merged, ...rest] : [tag, merged, ...(second === undefined ? [] : [second]), ...rest];
  }
  const dom = typeof spec === "object" && spec !== null && "dom" in spec ? spec.dom : spec;
  if (dom instanceof HTMLElement) for (const [key, value] of Object.entries(attrs)) dom.setAttribute(key, join(key, dom.getAttribute(key), value));
  return spec;
}
