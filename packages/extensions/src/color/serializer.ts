import { isElement } from "@editor-components/core";
import { type DOMOutputSpec, DOMSerializer, type Schema } from "prosemirror-model";
import type { Palette } from "./palette";
import { type ColorResolver, colorDOMAttrs, isCSSColor, KINDS } from "./resolve";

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
  if (isElement(dom)) for (const [key, value] of Object.entries(attrs)) dom.setAttribute(key, join(key, dom.getAttribute(key), value));
  return spec;
}
