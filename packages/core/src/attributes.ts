import type { Mark, Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { Facet } from "./facet";

/** Attributes for an element the view draws: `class` and `style` join with others'; any other is the first given. */
export type ViewAttributes = Readonly<Record<string, string | undefined>>;

/** Attributes for what `T` draws: fixed, or read from the node or mark itself. */
export type AttributesFor<T> = ViewAttributes | ((value: T) => ViewAttributes | null | undefined);

type ByName<T> = Readonly<Record<string, readonly AttributesFor<T>[]>>;

const gather = <T>(inputs: readonly Readonly<Record<string, AttributesFor<T>>>[]): ByName<T> => {
  const out: Record<string, AttributesFor<T>[]> = {};
  for (const input of inputs) for (const [name, attrs] of Object.entries(input)) (out[name] ??= []).push(attrs);
  return out;
};

/**
 * Attributes the view gives each node's element, by node name, as a function of the node or fixed:
 * `nodeAttributes.of({ heading: (node) => ({ class: node.attrs.level === 1 ? "text-3xl" : "text-xl" }) })`.
 * A node view's own parts are named by their `data-slot` (`"code-header"`). They are the view's: the
 * HTML a document is written as, and what is copied, leaves them out. Classes from several extensions
 * join, so a style adds to a node's classes rather than replacing them.
 */
export const nodeAttributes = Facet.define<Readonly<Record<string, AttributesFor<Node>>>, ByName<Node>>({
  name: "nodeAttributes",
  combine: gather,
  static: true,
});

/** Attributes the view gives each mark's element, by mark name, as `nodeAttributes` gives nodes': `markAttributes.of({ link: { class: "underline" } })`. */
export const markAttributes = Facet.define<Readonly<Record<string, AttributesFor<Mark>>>, ByName<Mark>>({
  name: "markAttributes",
  combine: gather,
  static: true,
});

/** `attrs` with `more` added: classes and styles join, and any other attribute keeps the first value. */
export function joinAttributes(attrs: Record<string, string>, more: ViewAttributes | null | undefined): Record<string, string> {
  if (!more) return attrs;
  for (const [name, value] of Object.entries(more)) {
    if (value === undefined || value === "") continue;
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

/**
 * The attributes the editor's `nodeAttributes` give a node, or a node view's part named by its
 * `data-slot`, for a node view to put on what it draws: `setAttributes(header, attributesOf(state, "code-header", node))`.
 */
export const attributesOf = (state: EditorState, name: string, node: Node): Record<string, string> =>
  resolveAttributes(nodeAttributes.get(state)[name], node);

/** Put `attrs` on `dom`, a node view's element: classes and styles join the ones it has. */
export function setAttributes(dom: HTMLElement, attrs: ViewAttributes): void {
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === "") continue;
    if (name === "class") dom.classList.add(...value.split(/\s+/).filter(Boolean));
    else if (name === "style") dom.style.cssText = dom.style.cssText ? `${dom.style.cssText}; ${value}` : value;
    else dom.setAttribute(name, value);
  }
}
