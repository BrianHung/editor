import type { AttributeSpec, MarkSpec, NodeSpec, NodeType } from "prosemirror-model";
import type { Command, EditorState, Plugin, Transaction } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { type Extension, type ExtensionContext, Facet, makeExtension, nodeOf } from "./facet";

// The built-in facets, whose inputs make the schema, the plugins, the keymaps and the node views.

/** Plugins, or a function making them from the editor's context. */
export type PluginSource = Plugin | readonly Plugin[] | ((ctx: ExtensionContext) => Plugin | readonly Plugin[]);

/** Keys and their commands. A key bound to `null` is taken from every lower keymap. */
export type KeyBindings = Readonly<Record<string, Command | null>>;

/** ProseMirror plugins, highest priority first. */
export const plugins = Facet.define<PluginSource>({ name: "plugins" });

/** Keymaps, highest priority first: `keymap.of({ "Mod-b": toggleMark("bold") })`. */
export const keymap = Facet.define<KeyBindings | ((ctx: ExtensionContext) => KeyBindings)>({ name: "keymap" });

/** Node views by node name, as ProseMirror's `nodeViews` prop. A node's highest view or component draws it. */
export const nodeViews = Facet.define<Readonly<Record<string, NodeViewConstructor>>>({ name: "nodeViews" });

/** Filters that replace or drop a dispatched transaction before it applies, highest priority first. */
export const dispatchFilters = Facet.define<(tr: Transaction, state: EditorState) => Transaction | null>({ name: "dispatchFilters" });

/** Marks, by name, that every node holding blocks allows as node marks. */
export const blockMarks = Facet.define<readonly string[], readonly string[]>({ combine: (lists) => [...new Set(lists.flat())], name: "blockMarks" });

/** An attribute added to node types another extension defines, with how it reads from and writes to the DOM. */
export interface NodeAttrSpec extends AttributeSpec {
  /** The node types it goes on: a name, `"*"` for the `block` group, or a test of each type. */
  type: string | ((type: NodeType) => boolean);
  /** The attribute's name. */
  attr: string;
  /** The DOM attribute it is written as, or a function returning attributes to merge. */
  toDOM?: string | ((value: unknown) => Record<string, string> | null | undefined) | undefined;
  /** Read it back from a parsed element. Defaults to the `toDOM` attribute when that is a string. */
  parseDOM?: ((dom: HTMLElement) => unknown) | undefined;
}

/** Attributes added to existing node types. */
export const nodeAttrs = Facet.define<NodeAttrSpec>({ name: "nodeAttrs" });

/** @internal Node types by name. The first (highest) of a name is the one in the schema. */
export const nodeSpecs = Facet.define<{ name: string; spec: NodeSpec }>({ name: "nodes" });
/** @internal Mark types by name. The first (highest) of a name wins. */
export const markSpecs = Facet.define<{ name: string; spec: MarkSpec }>({ name: "marks" });

/** The component types a UI framework's package declares, by declaration merging. */
// biome-ignore lint/suspicious/noEmptyInterface: a framework's package fills it in, by declaration merging.
export interface ComponentTypes {}
/** What draws a node, as the framework declares it in `ComponentTypes`. */
export type NodeComponent = ComponentTypes extends { node: infer C } ? C : unknown;
/** What draws a mark, as the framework declares it in `ComponentTypes`. */
export type MarkComponent = ComponentTypes extends { mark: infer C } ? C : unknown;

/** A UI framework's components that draw nodes, by node name. Ranked with `nodeViews`. */
export const nodeComponents = Facet.define<{ name: string; component: NodeComponent }>({ name: "nodeComponents" });
/** A UI framework's components that draw marks, by mark name. */
export const markComponents = Facet.define<{ name: string; component: MarkComponent }>({ name: "markComponents" });

/** Plugins, or a function making them from the editor's context. */
export const definePlugin = (plugin: PluginSource): Extension => plugins.of(plugin);

/** A keymap, or a function making one from the editor's context. */
export const defineKeymap = (keys: KeyBindings | ((ctx: ExtensionContext) => KeyBindings)): Extension => keymap.of(keys);

/** Node views by node name. */
export const defineNodeViews = (views: Readonly<Record<string, NodeViewConstructor>>): Extension => nodeViews.of(views);

/** An attribute added to existing node types. */
export const defineNodeAttr = (spec: NodeAttrSpec): Extension => nodeAttrs.of(spec);

/** A filter that replaces or drops each dispatched transaction before it applies. */
export const defineDispatchFilter = (filter: (tr: Transaction, state: EditorState) => Transaction | null): Extension => dispatchFilters.of(filter);

/** Marks that every node holding blocks allows as node marks. */
export const defineBlockMarks = (marks: readonly string[]): Extension => blockMarks.of(marks);

/** Specs by name: a record, or ProseMirror's OrderedMap (`schema.spec.nodes`). */
export type SpecMap<S> = Record<string, S> | { forEach(fn: (name: string, spec: S) => void): void };

type NamesOf<S> = S extends Record<string, unknown> ? Extract<keyof S, string> : string;

const isOrderedMap = <S>(map: SpecMap<S>): map is { forEach(fn: (name: string, spec: S) => void): void } => typeof map.forEach === "function";

function entriesOf<S>(map: SpecMap<S>): [string, S][] {
  if (!isOrderedMap(map)) return Object.entries(map);
  const out: [string, S][] = [];
  map.forEach((name, spec) => void out.push([name, spec]));
  return out;
}

/** One extension of the parts of several. */
const flat = <Nodes extends string, Marks extends string>(extensions: Extension[]): Extension<Nodes, Marks> =>
  makeExtension({ parts: extensions.flatMap((e) => nodeOf(e).parts ?? []), children: null, priority: undefined });

/** Node types from a spec map, in its order. */
export function defineNodes<const S extends SpecMap<NodeSpec>>(specs: S): Extension<NamesOf<S>> {
  return flat(entriesOf<NodeSpec>(specs).map(([name, spec]) => nodeSpecs.of({ name, spec })));
}

/** Mark types from a spec map, in its order. */
export function defineMarks<const S extends SpecMap<MarkSpec>>(specs: S): Extension<never, NamesOf<S>> {
  return flat(entriesOf<MarkSpec>(specs).map(([name, spec]) => markSpecs.of({ name, spec })));
}
