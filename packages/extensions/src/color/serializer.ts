import { addAttrs } from "@editor-components/core/internal";
import { DOMSerializer, type Schema } from "prosemirror-model";
import type { Palette } from "./palette";
import { colorAttrsOf, colorDOMAttrs, type ColorResolver, isCSSColor, KINDS } from "./resolve";

/** A resolver that writes out `palette`'s colors for one scheme, for HTML read without the palette's CSS. CSS colors pass through. */
const paletteResolver =
  (palette: Palette, scheme: "light" | "dark"): ColorResolver =>
  (value, kind) => {
    if (isCSSColor(value)) return value;
    const entry = Object.hasOwn(palette, value) ? palette[value]?.[kind] : undefined;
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
      const colors = colorAttrsOf(node);
      if (!colors.color && !colors.background) return write(node);
      const plain = node.type.create({ ...node.attrs, color: null, background: null }, node.content, node.marks);
      return addAttrs(write(plain), colorDOMAttrs(colors, resolve));
    };
  }
  const marks = { ...base.marks };
  if (schema.marks.color)
    marks.color = (mark) => {
      const colors = colorAttrsOf(mark);
      return [colors.background ? "mark" : "span", colorDOMAttrs(colors, resolve), 0];
    };
  return new DOMSerializer(nodes, marks);
}
