import { defineKeymap, defineMarks, defineNodeAttr, union } from "@editor-components/core";
import { DOMSerializer, type Mark, type MarkType, type Node, type NodeType, type Schema } from "prosemirror-model";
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
export const isCSSColor = (value: string): boolean =>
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

/** The resolver `colorSerializer` writes with, while it writes; serializing is synchronous. */
let writing: ColorResolver | null = null;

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

/** Give the selection a background, or take it off when all of it has one. */
export const toggleBackground =
  (value = "yellow"): Command =>
  (state, dispatch) =>
    setBackground(backgroundOf(state) ? null : value)(state, dispatch);

/** Color the selected blocks that take colors (`defineColor({ blocks })`): `{ color }`, `{ background }` or both; null takes one off. */
export const setBlockColor =
  (attrs: Partial<ColorAttrs>): Command =>
  (state, dispatch) => {
    const { from, to } = state.selection;
    const tr = state.tr;
    let applies = false;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!("color" in node.attrs && "background" in node.attrs)) return true;
      applies = true;
      for (const kind of KINDS) if (kind in attrs && node.attrs[kind] !== attrs[kind]) tr.setNodeAttribute(pos, kind, attrs[kind] ?? null);
      return false;
    });
    if (!applies) return false;
    dispatch?.(tr);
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

/** Options for `defineColor`. */
export interface ColorOptions {
  /** Turns a stored value into CSS. Default `resolveColor`: CSS colors as they are, names as `var(--editor-<kind>-<name>)`. */
  resolve?: ColorResolver;
  /** Block types that take a color and a background of their own too, such as `["paragraph", "heading"]`. Default none. */
  blocks?: readonly string[];
  /** The key that toggles a background. Default ⌘⇧H. */
  highlightKey?: string;
  /** The background that key gives. Default `"yellow"`. */
  highlight?: string;
}

/**
 * Text and background colors: a `color` mark with `color` and `background` attributes, each a
 * palette's name or a CSS color, written as `data-color` and `data-background` with the resolved
 * `style`; a span, or a `<mark>` when it has a background. ⌘⇧H toggles a background; `setColor`
 * and `setBackground` set either. With `blocks`, those blocks take the same two attributes
 * (`setBlockColor`). HTML from earlier versions (`data-text-color`, `<mark data-color>`) reads as
 * the same colors, and a pasted `<mark>` is a yellow background.
 */
export function defineColor({ resolve = resolveColor, blocks = [], highlightKey = "Mod-Shift-h", highlight = "yellow" }: ColorOptions = {}) {
  const nodeTypes = new Set(blocks);
  // A node attribute's toDOM sees only its value, so each attribute writes its own half of the style.
  const blockAttr = (kind: ColorKind) =>
    defineNodeAttr({
      type: (type: NodeType) => nodeTypes.has(type.name),
      attr: kind,
      default: null,
      validate: "string|null",
      toDOM: (value) => (typeof value === "string" ? colorDOMAttrs({ [kind]: value }, writing ?? resolve) : null),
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
          {
            tag: "mark",
            getAttrs: (dom) =>
              dom.hasAttribute("data-background")
                ? { color: attrOf(dom, "data-color"), background: attrOf(dom, "data-background") }
                : // Earlier HTML: a `<mark data-color>` highlight, perhaps in a `data-text-color` span; or anyone's `<mark>`.
                  {
                    color: dom.parentElement?.closest("[data-text-color]")?.getAttribute("data-text-color") ?? null,
                    background: attrOf(dom, "data-color") ?? "yellow",
                  },
          },
          { tag: "span[data-text-color]", getAttrs: (dom) => ({ color: attrOf(dom, "data-text-color"), background: null }) },
        ],
        toDOM: (mark) => [mark.attrs.background ? "mark" : "span", colorDOMAttrs(mark.attrs, writing ?? resolve), 0],
      },
    }),
    nodeTypes.size ? union(blockAttr("color"), blockAttr("background")) : union(),
    defineKeymap({ [highlightKey]: toggleBackground(highlight) }),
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
export const paletteResolver =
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
  const during = <T>(run: () => T): T => {
    const previous = writing;
    writing = resolve;
    try {
      return run();
    } finally {
      writing = previous;
    }
  };
  return new (class extends DOMSerializer {
    override serializeFragment(...args: Parameters<DOMSerializer["serializeFragment"]>) {
      return during(() => super.serializeFragment(...args));
    }
    override serializeNode(node: Node, options?: { document?: Document }) {
      return during(() => super.serializeNode(node, options));
    }
  })(base.nodes, base.marks);
}
