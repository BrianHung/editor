import type { EditorState } from "prosemirror-state";
import { Plugin } from "prosemirror-state";
import { plugin } from "./extension";
import { Facet, sameItems } from "./facet";

/** Attributes for an element the view draws: `class` and `style` join with others'; any other is the first given. */
export type ViewAttributes = Readonly<Record<string, string | undefined>>;

/** Attributes for what `T` draws: fixed, or read from the node or mark itself. */
export type AttributesFor<T> = ViewAttributes | ((value: T) => ViewAttributes | null | undefined);

/**
 * Attributes for the editable element the view draws the document in, fixed or read from the
 * state: `contentAttributes.of({ class: "prose outline-none" })`. Classes and styles from several
 * extensions join, through ProseMirror's own `attributes` prop, so they join a plugin's too.
 */
export const contentAttributes: Facet<AttributesFor<EditorState>> = Facet.define({
  name: "contentAttributes",
  compare: sameItems,
  enables: (self) =>
    plugin.compute([self], (ctx) => {
      const list = ctx.facet(self);
      return list.length ? new Plugin({ props: { attributes: (state) => resolveAttributes(list, state) } }) : [];
    }),
});

/** An attribute left out: one not given, or an empty class or style. An empty `data-*` is there, as `data-empty=""`. */
export const absent = (name: string, value: string | undefined): value is undefined =>
  value === undefined || (value === "" && (name === "class" || name === "style"));

/** `attrs` with `more` added: classes and styles join, and any other attribute keeps the first value. */
export function joinAttributes(attrs: Record<string, string>, more: ViewAttributes | null | undefined): Record<string, string> {
  if (!more) return attrs;
  for (const [name, value] of Object.entries(more)) {
    if (absent(name, value)) continue;
    const before = attrs[name];
    if (before === undefined) attrs[name] = value;
    else if (name === "class") attrs[name] = `${before} ${value}`;
    else if (name === "style") attrs[name] = `${before}; ${value}`;
  }
  return attrs;
}

/** The attributes `list` gives `value`, joined. */
export function resolveAttributes<T>(list: readonly AttributesFor<T>[] | undefined, value: T): Record<string, string> {
  const out: Record<string, string> = {};
  for (const attrs of list ?? []) joinAttributes(out, typeof attrs === "function" ? attrs(value) : attrs);
  return out;
}
