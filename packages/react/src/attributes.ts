import { nodeAttributes, resolveAttributes } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type CSSProperties, useMemo } from "react";
import { useEditorState } from "./hooks";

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

/**
 * The props the editor's `nodeAttributes` give a node component's element, or one of its parts by
 * name: `<pre {...joinProps(props, useNodeAttributes("code_block", node))}>`. They are static, so
 * they change only with the node.
 */
export function useNodeAttributes(name: string, node: Node): AttributeProps {
  const list = useEditorState((state) => nodeAttributes.get(state)[name]);
  return useMemo(() => (list ? attributeProps(resolveAttributes(list, node)) : noAttributes), [list, node]);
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

/**
 * Props for each part a node component draws, by its `data-slot`: the slot, the style the part
 * needs to work, and what `nodeAttributes` gives that name. `const part = useNodeParts(node)`,
 * then `<span {...part("bookmark-title", { whiteSpace: "nowrap" })}>`.
 */
export function useNodeParts(node: Node): (slot: string, style?: CSSProperties) => Record<string, unknown> {
  const all = useEditorState((state) => nodeAttributes.get(state));
  return useMemo(
    () => (slot, style) => {
      const list = all[slot];
      const own: { "data-slot": string; className?: string | undefined; style?: CSSProperties | undefined } = { "data-slot": slot, style };
      return joinProps(own, list ? attributeProps(resolveAttributes(list, node)) : noAttributes);
    },
    [all, node],
  );
}

/** `attrs` with the style a part needs to work under its own: `withStyle(useNodeAttributes("media-resize", node), { touchAction: "none" })`. */
export function withStyle(attrs: AttributeProps, style: CSSProperties): AttributeProps {
  return { ...attrs, style: { ...style, ...attrs.style } };
}
