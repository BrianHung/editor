import { type nodeAttributes, resolveAttributes } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import type { CSSProperties } from "react";

/** `color: red; margin-top: 0` as React's style object. Custom properties keep their names. */
export function styleObject(css: string): CSSProperties {
  const out: Record<string, string> = {};
  for (const declaration of css.split(";")) {
    const colon = declaration.indexOf(":");
    if (colon < 0) continue;
    const name = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (!name || !value) continue;
    out[name.startsWith("--") ? name : name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = value;
  }
  return out;
}

/** View attributes as React props: `class` as `className`, `style` as an object, the rest as they are. */
export type AttributeProps = Readonly<{ className?: string; style?: CSSProperties } & Record<string, unknown>>;

/** React props from view attributes: `class` as `className`, `style` as an object. */
export function attributeProps(attrs: Readonly<Record<string, string>>): AttributeProps {
  const { class: className, style, ...rest } = attrs;
  return { ...rest, ...(className ? { className } : {}), ...(style ? { style: styleObject(style) } : {}) };
}

const noAttributes: AttributeProps = {};

/** The props `nodeAttributes` give `name` on `node`, from the editor's record of them. */
export function attributesFor(all: ReturnType<typeof nodeAttributes.get>, name: string, node: Node): AttributeProps {
  const list = all[name];
  return list ? attributeProps(resolveAttributes(list, node)) : noAttributes;
}

/** `given` with `more` added: classes and styles join, and `more`'s other props win. */
export function joinProps<P extends { className?: string | undefined; style?: CSSProperties | undefined }>(given: P, more: AttributeProps): P {
  if (more === noAttributes) return given;
  const { className, style, ...rest } = more;
  return {
    ...given,
    ...rest,
    className: [given.className, className].filter(Boolean).join(" ") || undefined,
    style: style ? { ...given.style, ...style } : given.style,
  };
}

/** `attrs` with the style a part needs to work under its own: `withStyle(attrs("media-resize"), { touchAction: "none" })`. */
export function withStyle(attrs: AttributeProps, style: CSSProperties): AttributeProps {
  return { ...attrs, style: { ...style, ...attrs.style } };
}
