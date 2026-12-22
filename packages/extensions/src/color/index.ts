import { Command, type Extension, Prec, markSpecs, nodeAttr, plugin, union, sameFor, skipHistory } from "@editor-components/core";
import type { Mark, MarkSpec, MarkType, Node, NodeType } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, PluginKey } from "prosemirror-state";
import { canMark, canMarkAt } from "../utils/schema";
import {
  type ColorAttrs,
  colorAttrsOf,
  type ColorKind,
  KINDS,
  dropPastedColor,
  type PastedColor,
  attrOf,
  colorAttrs,
  CSS_PROPERTY,
  type ColorResolver,
  colorDOMAttrs,
  resolveColor,
  colorSerializer,
  matchPalette,
  paletteCSS,
  paletteLabel,
} from "./values";
import { markdownRule, htmlElement, htmlTag } from "@editor-components/markdown/rules";

/**
 * Text and background colors, stored as written: a palette's name (`"red"`) or a CSS color
 * (`"#e03e3e"`, `"rgb(…)"`, `"oklch(…)"`). Nothing here knows which names exist; a resolver turns a
 * value into what CSS draws, and a palette, if the app has one, gives each name its light and dark.
 */
export type { ColorAttrs, ColorKind, ColorResolver, Palette, PaletteEntry, PaletteValue, PastedColor } from "./values";
export { resolveColor } from "./values";

type TextRange = { from: number; to: number };

/**
 * Set `kind` on the text in `range`, or the selection's, keeping the other, or take it off with null;
 * with a cursor (and no range), on what is typed next. Fails when the text already has it.
 */
const setMarkColor =
  (kind: ColorKind, value: string | null, range?: TextRange): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.color;
    if (!type) return false;
    const { doc, selection } = state;
    const empty = range ? range.from === range.to : selection.empty;
    const { $from } = selection;
    const ranges = range ? [{ $from: doc.resolve(range.from), $to: doc.resolve(range.to) }] : selection.ranges;
    if (empty ? !canMarkAt($from, state.storedMarks ?? $from.marks(), type) : !ranges.some(({ $from, $to }) => canMark(doc, $from.pos, $to.pos, type)))
      return false;
    const next = (mark: Mark | undefined) => {
      const attrs = { color: null, background: null, ...mark?.attrs, [kind]: value };
      return attrs.color || attrs.background ? type.create(attrs) : null;
    };
    const same = (had: Mark | undefined, mark: Mark | null) => (mark ? !!had && mark.eq(had) : !had);
    if (empty) {
      const had = type.isInSet(state.storedMarks ?? $from.marks()) ?? undefined;
      const mark = next(had);
      if (same(had, mark)) return false;
      if (dispatch) {
        const tr = state.tr.removeStoredMark(type);
        dispatch((mark ? tr.addStoredMark(mark) : tr).scrollIntoView());
      }
      return true;
    }
    // Each run keeps its own other color: the runs that change, and what each becomes.
    const runs: { from: number; to: number; mark: Mark | null }[] = [];
    for (const { $from, $to } of ranges) {
      state.doc.nodesBetween($from.pos, $to.pos, (node, pos, parent) => {
        if (!node.isInline) return true;
        const had = type.isInSet(node.marks) ?? undefined;
        const mark = next(had);
        // Text where the mark can't go (its block, or a mark like inline code that excludes it) stays as it is.
        const takes = !mark || (!!parent?.type.allowsMarkType(type) && mark.isInSet(mark.addToSet(type.removeFromSet(node.marks))));
        if (!same(had, mark) && takes) runs.push({ from: Math.max(pos, $from.pos), to: Math.min(pos + node.nodeSize, $to.pos), mark });
        return false;
      });
    }
    if (!runs.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const { from, to, mark } of runs) {
        if (mark) tr.addMark(from, to, mark);
        else tr.removeMark(from, to, type);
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

const setColor = (value: string | null, range?: TextRange) => setMarkColor("color", value, range);
const setBackground = (value: string | null, range?: TextRange) => setMarkColor("background", value, range);
const colorOf = (state: EditorState) => markColorOf(state, "color", state.schema.marks.color);
const backgroundOf = (state: EditorState) => markColorOf(state, "background", state.schema.marks.color);

/** Give the selection the background `value`, or take it off when all of it has one. */
const toggleBackground =
  (value: string): Command =>
  (state, dispatch) =>
    setBackground(backgroundOf(state) ? null : value)(state, dispatch);

/** Whether a block takes colors: `color({ blocks })` gave its type the attributes. */
const takesColor = (node: Node) => "color" in node.attrs && "background" in node.attrs;

const setBlockColor =
  (attrs: Partial<ColorAttrs>): Command =>
  (state, dispatch) => {
    const { from, to } = state.selection;
    const blocks: { node: Node; pos: number }[] = [];
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!takesColor(node)) return true;
      // One inside the last one found takes its place.
      const last = blocks.at(-1);
      if (last && pos < last.pos + last.node.nodeSize) blocks.pop();
      blocks.push({ node, pos });
      return true;
    });
    const changes = blocks.flatMap(({ node, pos }) =>
      KINDS.flatMap((kind) => (kind in attrs && node.attrs[kind] !== (attrs[kind] ?? null) ? [{ pos, kind, value: attrs[kind] ?? null }] : [])),
    );
    if (!changes.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const { pos, kind, value } of changes) tr.setNodeAttribute(pos, kind, value);
      dispatch(tr);
    }
    return true;
  };

function blockColorOf(state: EditorState): ColorAttrs {
  const { selection } = state;
  const colors = (node: Node): ColorAttrs => colorAttrsOf(node);
  if (selection instanceof NodeSelection && takesColor(selection.node)) return colors(selection.node);
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (takesColor(node)) return colors(node);
  }
  return { color: null, background: null };
}

const toggleHighlight = Command.define({ name: "toggleHighlight", keys: ["Mod-Shift-h"], prec: Prec.default });

/** A color picked for text or for a background; null is the default. */
export interface PickedColor {
  kind: ColorKind;
  color: string | null;
}

const recentKey = new PluginKey<readonly PickedColor[]>("recentColors");

/** The colors picked in this editor, latest first, each once, five at most. */
const recentColors = new Plugin<readonly PickedColor[]>({
  key: recentKey,
  state: {
    init: () => [],
    apply(tr, recent) {
      const picked: PickedColor | undefined = tr.getMeta(recentKey);
      if (!picked) return recent;
      return [picked, ...recent.filter((p) => p.kind !== picked.kind || p.color !== picked.color)].slice(0, 5);
    },
  },
});

const recentColorsOf = (state: EditorState): readonly PickedColor[] => recentKey.getState(state) ?? [];

const rememberColor =
  (picked: PickedColor): Command =>
  (state, dispatch) => {
    dispatch?.(skipHistory(state.tr.setMeta(recentKey, picked)));
    return true;
  };

const applyLastColor: Command = (state, dispatch) => {
  const last = recentColorsOf(state)[0];
  return !!last && (last.kind === "color" ? setColor : setBackground)(last.color)(state, dispatch);
};

const element = htmlElement("html_color", (tag, attrs) => tag === "mark" || (tag === "span" && ("data-color" in attrs || "data-background" in attrs)));

/** A background is a `<mark>`, which renderers highlight; text color alone is a `<span>`. */
const tagOf = (mark: Mark) => (colorAttrsOf(mark).background ? "mark" : "span");

/**
 * Colors as the HTML the mark writes, without the resolved style: `<span data-color="red">` for text,
 * `<mark data-background="yellow">` for a background. A `<mark>` from elsewhere is a `highlight`
 * background, `color`'s. A block's color is left out.
 */
const colorMarkdown = ({ highlight = "yellow" }: Pick<ColorOptions, "highlight"> = {}) =>
  markdownRule.of({
    marks: {
      color: {
        open: (_state, mark) => htmlTag(tagOf(mark), { "data-color": colorAttrsOf(mark).color, "data-background": colorAttrsOf(mark).background }),
        close: (_state, mark) => `</${tagOf(mark)}>`,
      },
    },
    tokens: {
      html_color: {
        mark: "color",
        getAttrs: (token) => ({
          color: token.attrGet("data-color"),
          background: token.attrGet("data-background") ?? (token.tag === "mark" ? highlight : null),
        }),
      },
    },
    plugins: [element],
  });

/** Options for `color`. */
export interface ColorOptions {
  /** Turns a stored value into CSS. Default `resolveColor`: CSS colors as they are, names as `var(--editor-<kind>-<name>)`. */
  resolve?: ColorResolver | undefined;
  /**
   * What a color pasted as an inline style becomes. Default: dropped, since another app writes its
   * theme's colors on everything (Google Docs gives all text `color: #000000`). `color.matchPalette(palette)`
   * keeps the ones near a palette's colors, as their names. Colors copied from this editor keep their
   * stored values either way.
   */
  paste?: PastedColor | undefined;
  /** Block types that take a color and a background of their own too, such as `["paragraph", "heading"]`. Default none. */
  blocks?: readonly string[] | undefined;
  /** The background `color.toggleHighlight` (⌘⇧H) gives, and a pasted `<mark>` has. Default `"yellow"`. */
  highlight?: string | undefined;
}

/** The color mark's spec. */
const colorSpec = (resolve: ColorResolver, paste: PastedColor, highlight: string): MarkSpec => ({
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
});

/**
 * Text and background colors: a `color` mark with `color` and `background` attributes, each a
 * palette's name or a CSS color, and the same attributes on `blocks`; and the colors picked lately
 * (`color.remember`, `color.recentOf`).
 */
export function color({ resolve = resolveColor, paste = dropPastedColor, blocks = [], highlight = "yellow" }: ColorOptions = {}): Extension {
  return union(colorParts(resolve, paste, highlight), blocks.length ? blockColors(new Set(blocks), resolve) : union());
}

/** The color mark and what goes with it, made once for each set of options, so the feature added twice adds the same parts. */
const colorParts = sameFor(
  (resolve: ColorResolver, paste: PastedColor, highlight: string): Extension =>
    union(
      markSpecs.of({ color: colorSpec(resolve, paste, highlight) }),
      toggleHighlight.handler.of(toggleBackground(highlight)),
      plugin.of(recentColors),
      color.markdown({ highlight }),
    ),
);

/** The color and background attributes on `nodeTypes`. A node attribute's toDOM sees only its value, so each attribute writes its own half of the style. */
const blockColors = (nodeTypes: ReadonlySet<string>, resolve: ColorResolver) =>
  union(
    ...KINDS.map((kind) =>
      nodeAttr.of({
        type: (type: NodeType) => nodeTypes.has(type.name),
        attr: kind,
        default: null,
        validate: "string|null",
        toDOM: (value) => (typeof value === "string" ? colorDOMAttrs({ [kind]: value }, resolve) : null),
        parseDOM: (dom) => attrOf(dom, `data-${kind}`),
      }),
    ),
  );

/** Colors as the HTML the mark writes: `<span data-color="red">`, `<mark data-background="yellow">`. */
color.markdown = colorMarkdown;

/** The `color` and `background` of a color mark, or of a block that takes them (`color`'s `blocks`). */
color.attrsOf = colorAttrsOf;

/**
 * A serializer that writes colors with their values inline, for HTML read outside the editor (an
 * email, a feed): `htmlOf(doc, { serializer: color.serializer(doc.type.schema, { palette, scheme: "light" }) })`.
 * Give it a palette and a scheme, or a resolver of your own.
 */
color.serializer = colorSerializer;

/** Highlight the selection in `value`, or take a highlight of that color off: `color.toggleBackground(value)`. */
color.toggleBackground = toggleBackground;

/** Color the selected text, or the text in `range`: a palette's name or a CSS color; null takes it off. */
color.set = setColor;

/** Give the selected text, or the text in `range`, a background: a palette's name or a CSS color; null takes it off. */
color.setBackground = setBackground;

/**
 * Color the selected blocks that take colors (`color({ blocks })`): `{ color }`, `{ background }`
 * or both; null takes one off. Each is the innermost such block, the one `color.blockOf` reads: a
 * paragraph in a list item, where both take colors. Fails when none would change.
 */
color.setBlock = setBlockColor;

/**
 * Toggle a background on the selection, `color`'s `highlight` (`color.toggleBackground(highlight)`):
 * ⌘⇧H. Move it with `color.toggleHighlight.keys(keys)`, or take it off with `color.toggleHighlight.keys([])`.
 */
color.toggleHighlight = toggleHighlight;

/** Color the selection with the color picked last; fails before any pick, so ⌘⇧H's own background applies. */
color.applyLast = applyLastColor;

/** Note a color picked from a menu, for its "Last used" and for `color.applyLast`. */
color.remember = rememberColor;

/** The selected text's color as stored, or null when it has none or a mix. */
color.textColorOf = colorOf;

/** The selected text's background as stored, or null when it has none or a mix. */
color.backgroundOf = backgroundOf;

/**
 * The colors of the innermost block at the selection's start that takes them, or nulls: the selected
 * block itself under a node selection, as `color.setBlock` colors it.
 */
color.blockOf = blockColorOf;

/** The colors `color.remember` noted, latest first. */
color.recentOf = recentColorsOf;

/**
 * Pasted colors as the nearest of `palette`'s names by hue, dropping what reads as no color and any
 * hue further than `maxHueDistance` degrees (40) from every entry's.
 */
color.matchPalette = matchPalette;

/**
 * A palette as CSS: `--editor-color-<name>` and `--editor-background-<name>` on `selector` (default
 * `:where(:root)`), each `light-dark()` where it has two, so the `color-scheme` of where it is drawn
 * picks one. Put it in a `<style>`, or a stylesheet at build time.
 */
color.paletteCSS = paletteCSS;

/** A palette entry's label: its own, or its name capitalized. */
color.paletteLabel = paletteLabel;
