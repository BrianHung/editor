import type { InputRule } from "prosemirror-inputrules";
import type { AttributeSpec, MarkSpec, NodeSpec, NodeType } from "prosemirror-model";
import type { Command, Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { type Extension, type ExtensionContext, leaf, type PluginSource } from "./extension";
import { defineFacet } from "./facet";

/*
 * The built-in facets. Everything an editor is made of is an input to one of these: the schema's
 * nodes and marks, plugins, keys, input rules, node views. The `define*` functions are shorthand for
 * their `of`, and a plugin can read any of them with `ctx.facet(…)` while it is made (all the keys
 * bound, say, for a help panel). They are static: the schema and plugins are fixed per configuration.
 */

/** Node types by name. The first (highest) of a name is the one in the schema; `doc` is the top node. */
export const nodeSpecs = defineFacet<{ name: string; spec: NodeSpec }>({ static: true, name: "nodeSpecs" });
/** Mark types by name. The first (highest) of a name wins. */
export const markSpecs = defineFacet<{ name: string; spec: MarkSpec }>({ static: true, name: "markSpecs" });
/** Attributes added to node types defined elsewhere. */
export const nodeAttrs = defineFacet<{ type: NodeAttrTarget; attr: string; spec: NodeAttrSpec }>({ static: true, name: "nodeAttrs" });
/** ProseMirror plugins, highest priority first. */
export const plugins = defineFacet<PluginSource>({ static: true, name: "plugins" });
/** Keymaps, highest priority first: a key one handles never reaches a lower one. */
export const keymaps = defineFacet<Readonly<Record<string, Command>>>({ static: true, name: "keymaps" });
/** Input rules, gathered into the editor's one input-rules plugin. */
export const inputRules = defineFacet<InputRule | readonly InputRule[] | ((ctx: ExtensionContext) => InputRule | readonly InputRule[])>({
  static: true,
  name: "inputRules",
});
/** Node views by node name. The first (highest) of a name wins. */
export const nodeViews = defineFacet<{ name: string; view: NodeViewConstructor }>({ static: true, name: "nodeViews" });
/** A UI framework's components that draw nodes and marks, handed back by `resolve` for the framework to render. */
export const components = defineFacet<{ target: "node" | "mark"; name: string; component: unknown }>({ static: true, name: "components" });

/** Anything that lists specs by name: a plain record, or ProseMirror's OrderedMap (`schema.spec.nodes`). */
export type SpecMap<S> = Record<string, S> | { forEach(fn: (name: string, spec: S) => void): void };

const entriesOf = <S>(map: SpecMap<S>): [string, S][] => {
  if (typeof map.forEach !== "function") return Object.entries(map as Record<string, S>);
  const out: [string, S][] = [];
  (map as { forEach(fn: (name: string, spec: S) => void): void }).forEach((name, spec) => {
    out.push([name, spec]);
  });
  return out;
};

const many = (parts: Extension[]): Extension => ({ parts: parts.flatMap((p) => p.parts ?? []), children: null, priority: undefined });

/** The names in a spec map: a record's keys, or any name for an OrderedMap. */
type NamesOf<S> = S extends Record<string, unknown> ? Extract<keyof S, string> : string;

/**
 * Node types, as ProseMirror's own spec map: `defineNodes({ heading: { content: "inline*", … } })`.
 * Anything that already is one drops in too: prosemirror-schema-basic's `nodes`, prosemirror-tables'
 * `tableNodes()`, or another editor's `schema.spec.nodes`. Their order is kept. As in ProseMirror,
 * the node named `doc` is the top node. Shorthand for `nodeSpecs.of({ name, spec })` per node.
 */
export function defineNodes<const S extends SpecMap<NodeSpec>>(specs: S): Extension<NamesOf<S>, never> {
  return many(entriesOf<NodeSpec>(specs).map(([name, spec]) => nodeSpecs.of({ name, spec }))) as Extension<NamesOf<S>, never>;
}

/** Mark types, as ProseMirror's own spec map: `defineMarks({ strong: { … } })`, or `schema.spec.marks`. */
export function defineMarks<const S extends SpecMap<MarkSpec>>(specs: S): Extension<never, NamesOf<S>> {
  return many(entriesOf<MarkSpec>(specs).map(([name, spec]) => markSpecs.of({ name, spec }))) as Extension<never, NamesOf<S>>;
}

/** An attribute another extension adds to a node type, with how it reads from and writes to the DOM. */
export interface NodeAttrSpec extends AttributeSpec {
  /** The DOM attribute it is written as, or a function returning attributes to merge. Unset: not rendered. */
  toDOM?: string | ((value: unknown) => Record<string, string> | null | undefined);
  /** Read it back from a parsed element. Defaults to the `toDOM` attribute when that is a string. */
  parseDOM?: (dom: HTMLElement) => unknown;
}

/**
 * The node types an attribute goes on: a name (`"paragraph"`), `"*"` for every node in the `block`
 * group, or a test of each node type in the finished schema (`(type) => type.isTextblock`).
 */
export type NodeAttrTarget = string | ((type: NodeType) => boolean);

/** Add an attribute to existing node types. */
export function defineNodeAttr(spec: NodeAttrSpec & { type: NodeAttrTarget; attr: string }): Extension<never, never> {
  const { type, attr, ...rest } = spec;
  return nodeAttrs.of({ type, attr, spec: rest });
}

/** A ProseMirror plugin, or a function that makes plugins once the schema is known. Shorthand for `plugins.of`. */
export function definePlugin(plugin: Plugin | Plugin[] | ((ctx: ExtensionContext) => Plugin | Plugin[])): Extension<never, never> {
  return plugins.of(plugin);
}

/** Keys: `{ "Mod-b": toggleMark("bold") }`. A key handled by a higher extension never reaches a lower one. Shorthand for `keymaps.of`. */
export function defineKeymap(keys: Record<string, Command>): Extension<never, never> {
  return keymaps.of(keys);
}

/** Input rules, gathered into the editor's one input-rules plugin (so `undoInputRule` takes any of them back). */
export function defineInputRule(make: InputRule | InputRule[] | ((ctx: ExtensionContext) => InputRule | InputRule[])): Extension<never, never> {
  return inputRules.of(make);
}

/** A node view for a node type. */
export function defineNodeView(name: string, view: NodeViewConstructor): Extension<never, never> {
  return nodeViews.of({ name, view });
}

/**
 * A UI framework's component that draws a node or mark, such as a React node view. The core never
 * calls it: `resolve` hands it back in `components`, for the framework's editor to render.
 * `@editor-components/react`'s `defineNodeComponent` and `defineMarkComponent` type it for React.
 */
export function defineComponent(target: "node" | "mark", name: string, component: unknown): Extension<never, never> {
  return components.of({ target, name, component });
}

export { leaf };
