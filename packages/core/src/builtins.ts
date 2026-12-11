import type { AttributeSpec, MarkSpec, NodeSpec, NodeType } from "prosemirror-model";
import type { Command, Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { type Extension, type ExtensionContext, makeExtension, nodeOf } from "./extension";
import { facets } from "./facet";

/* The `define*` functions: shorthand for the built-in facets' `of` (`facets` in `./facet`). */

/** Anything that lists specs by name: a plain record, or ProseMirror's OrderedMap (`schema.spec.nodes`). */
export type SpecMap<S> = Record<string, S> | { forEach(fn: (name: string, spec: S) => void): void };

/** ProseMirror's OrderedMap, rather than a record: it has a `forEach` method. */
const isOrderedMap = <S>(map: SpecMap<S>): map is { forEach(fn: (name: string, spec: S) => void): void } => typeof map.forEach === "function";

const entriesOf = <S>(map: SpecMap<S>): [string, S][] => {
  if (!isOrderedMap(map)) return Object.entries(map);
  const out: [string, S][] = [];
  map.forEach((name, spec) => {
    out.push([name, spec]);
  });
  return out;
};

/** One extension of the parts of several one-part extensions. */
const many = <Nodes extends string, Marks extends string>(parts: Extension[]): Extension<Nodes, Marks> =>
  makeExtension({ parts: parts.flatMap((p) => nodeOf(p).parts ?? []), children: null, priority: undefined });

/** The names in a spec map: a record's keys, or any name for an OrderedMap. */
type NamesOf<S> = S extends Record<string, unknown> ? Extract<keyof S, string> : string;

/**
 * Node types, as ProseMirror's own spec map: `defineNodes({ heading: { content: "inline*", … } })`.
 * Anything that already is one drops in too: prosemirror-schema-basic's `nodes`, prosemirror-tables'
 * `tableNodes()`, or another editor's `schema.spec.nodes`. Their order is kept. As in ProseMirror,
 * the node named `doc` is the top node. Shorthand for `facets.nodes.of({ name, spec })` per node.
 */
export function defineNodes<const S extends SpecMap<NodeSpec>>(specs: S): Extension<NamesOf<S>, never> {
  return many<NamesOf<S>, never>(entriesOf<NodeSpec>(specs).map(([name, spec]) => facets.nodes.of({ name, spec })));
}

/** Mark types, as ProseMirror's own spec map: `defineMarks({ strong: { … } })`, or `schema.spec.marks`. */
export function defineMarks<const S extends SpecMap<MarkSpec>>(specs: S): Extension<never, NamesOf<S>> {
  return many<never, NamesOf<S>>(entriesOf<MarkSpec>(specs).map(([name, spec]) => facets.marks.of({ name, spec })));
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
  return facets.nodeAttrs.of({ type, attr, spec: rest });
}

/** A ProseMirror plugin, or a function that makes plugins once the schema is known. Shorthand for `facets.plugins.of`. */
export function definePlugin(plugin: Plugin | Plugin[] | ((ctx: ExtensionContext) => Plugin | Plugin[])): Extension<never, never> {
  return facets.plugins.of(plugin);
}

/** Keys and what they run. A key given `null` is unbound: no keymap below this one gets it, and it does what the browser does (Tab moves focus). */
export type KeyBindings = Readonly<Record<string, Command | null>>;

/**
 * Keys: `{ "Mod-b": toggleMark("bold") }`. A key handled by a higher extension never reaches a lower
 * one, and one bound to `null` is taken from every lower one: `withPriority(defineKeymap({ Tab: null }), Priority.high)`.
 * Give a function of the context for keys that depend on a facet. Shorthand for `facets.keymaps.of`.
 */
export function defineKeymap(keys: KeyBindings | ((ctx: ExtensionContext) => KeyBindings)): Extension<never, never> {
  return facets.keymaps.of(keys);
}

/** Node views by node type, as ProseMirror's `nodeViews` prop: `defineNodeViews({ image: (node) => new ImageView(node) })`. */
export function defineNodeViews(views: Readonly<Record<string, NodeViewConstructor>>): Extension<never, never> {
  return many<never, never>(Object.entries(views).map(([name, view]) => facets.nodeViews.of({ name, view })));
}
