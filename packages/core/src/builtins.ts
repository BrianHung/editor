import type { InputRule } from "prosemirror-inputrules";
import type { AttributeSpec, MarkSpec, NodeSpec, NodeType } from "prosemirror-model";
import type { Command, Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { type Extension, type ExtensionContext, makeExtension, nodeOf } from "./extension";
import * as facets from "./facets";

/* The `define*` functions: shorthand for the built-in facets' `of` (`./facets`). */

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

/** Keys: `{ "Mod-b": toggleMark("bold") }`. A key handled by a higher extension never reaches a lower one. Shorthand for `facets.keymaps.of`. */
export function defineKeymap(keys: Record<string, Command>): Extension<never, never> {
  return facets.keymaps.of(keys);
}

/** Input rules, gathered into the editor's one input-rules plugin (so `undoInputRule` takes any of them back). */
export function defineInputRule(make: InputRule | InputRule[] | ((ctx: ExtensionContext) => InputRule | InputRule[])): Extension<never, never> {
  return facets.inputRules.of(make);
}

/** A node view for a node type. */
export function defineNodeView(name: string, view: NodeViewConstructor): Extension<never, never> {
  return facets.nodeViews.of({ name, view });
}

/**
 * A UI framework's component that draws a node or mark, such as a React node view. The core never
 * calls it: `resolve` hands it back in `components`, for the framework's editor to render.
 * `@editor-components/react`'s `defineNodeComponent` and `defineMarkComponent` type it for React.
 */
export function defineComponent<C>(target: "node" | "mark", name: string, component: C): Extension<never, never> {
  return facets.components.of({ target, name, component });
}
