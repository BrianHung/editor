import { type InputRule, inputRules as inputRulesPlugin } from "prosemirror-inputrules";
import type { AttributeSpec, MarkSpec, NodeSpec, NodeType, Schema } from "prosemirror-model";
import { type Command, type EditorState, Plugin, type PluginKey, type Transaction } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { editorError } from "./diagnostic";
import { transactionLog } from "./view";
import { clickCount, composingKeymap, mac } from "./dom";
import { inputRule } from "./input-rules";
import { assertIn, schemaOf } from "./schema";
import { addEffects, defineEffect, effectValues, skipHistory } from "./transaction";
import {
  Priority,
  type ExtensionContext,
  type Extension,
  type NodesOf,
  type MarksOf,
  type Part,
  makeExtension,
  treeOf,
  type Facet,
  defineFacet,
  outputOf,
  isInput,
  sameItems,
  byFacet,
  type Built,
  type Swapped,
  configuration,
  locate,
  contentsOf,
} from "./facet";
import { type KeyBindings, keymap } from "./facet";
// The built-in facets, whose inputs make the schema, the plugins, the keymaps and the node views.

/** Plugins, or a function making them from the editor's context. */
export type PluginSource = Plugin | readonly Plugin[] | ((ctx: ExtensionContext) => Plugin | readonly Plugin[]);

/** ProseMirror plugins, highest priority first. */
export const plugins = defineFacet<PluginSource>({ name: "plugins" });

/** Node views by node name, as ProseMirror's `nodeViews` prop. A node's highest view or component draws it. */
export const nodeViews = defineFacet<Readonly<Record<string, NodeViewConstructor>>>({ name: "nodeViews" });

/** Filters that replace or drop a dispatched transaction before it applies, highest priority first. */
export const dispatchFilter = defineFacet<(tr: Transaction, state: EditorState) => Transaction | null>({ name: "dispatchFilter" });

/** Marks, by name, that every node holding blocks allows as node marks. */
export const blockMarks = defineFacet<readonly string[], readonly string[]>({ combine: (lists) => [...new Set(lists.flat())], name: "blockMarks" });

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
export const nodeAttr = defineFacet<NodeAttrSpec>({ name: "nodeAttr" });

/** Node types by name. The first (highest) of a name is the one in the schema. */
export const nodeSpecs = defineFacet<{ name: string; spec: NodeSpec }>({ name: "nodes" });
/** Mark types by name. The first (highest) of a name wins. */
export const markSpecs = defineFacet<{ name: string; spec: MarkSpec }>({ name: "marks" });

/** The component types a UI framework's package declares, by declaration merging. */
// biome-ignore lint/suspicious/noEmptyInterface: a framework's package fills it in, by declaration merging.
export interface ComponentTypes {}
/** What draws a node, as the framework declares it in `ComponentTypes`. */
export type NodeComponent = ComponentTypes extends { node: infer C } ? C : unknown;
/** What draws a mark, as the framework declares it in `ComponentTypes`. */
export type MarkComponent = ComponentTypes extends { mark: infer C } ? C : unknown;

/** A UI framework's components that draw nodes, by node name. Ranked with `nodeViews`. */
export const nodeComponents = defineFacet<{ name: string; component: NodeComponent }>({ name: "nodeComponents" });
/** A UI framework's components that draw marks, by mark name. */
export const markComponents = defineFacet<{ name: string; component: MarkComponent }>({ name: "markComponents" });

/** Plugins, or a function making them from the editor's context. */
export const definePlugin = (plugin: PluginSource): Extension => plugins.of(plugin);

/** A keymap, or a function making one from the editor's context. */
export const defineKeymap = (keys: KeyBindings | ((ctx: ExtensionContext) => KeyBindings)): Extension => keymap.of(keys);

/** Node views by node name. */
export const defineNodeViews = (views: Readonly<Record<string, NodeViewConstructor>>): Extension => nodeViews.of(views);

/** An attribute added to existing node types. */
export const defineNodeAttr = (spec: NodeAttrSpec): Extension => nodeAttr.of(spec);

/** A filter that replaces or drops each dispatched transaction before it applies. */
export const defineDispatchFilter = (filter: (tr: Transaction, state: EditorState) => Transaction | null): Extension => dispatchFilter.of(filter);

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
  makeExtension({ parts: extensions.flatMap((e) => treeOf(e).parts ?? []), children: null, priority: undefined });

/** Node types from a spec map, in its order. */
export function defineNodes<const S extends SpecMap<NodeSpec>>(specs: S): Extension<NamesOf<S>> {
  return flat(entriesOf<NodeSpec>(specs).map(([name, spec]) => nodeSpecs.of({ name, spec })));
}

/** Mark types from a spec map, in its order. */
export function defineMarks<const S extends SpecMap<MarkSpec>>(specs: S): Extension<never, NamesOf<S>> {
  return flat(entriesOf<MarkSpec>(specs).map(([name, spec]) => markSpecs.of({ name, spec })));
}

let compartmentCount = 0;

/** A part of the configuration that can be swapped while the editor runs. It holds plugins, keys, rules and facet values, not nodes or marks. */
export class Compartment {
  private constructor(
    /** @internal */
    readonly name: string,
  ) {}

  /** Define a compartment, named for debugging. */
  static define(name = `compartment${++compartmentCount}`): Compartment {
    return new Compartment(name);
  }

  /** The compartment in an extension tree, holding `extension` until it is reconfigured. */
  of<E extends Extension>(extension: E): Extension<NodesOf<E>, MarksOf<E>> {
    return makeExtension({ parts: null, children: [extension], priority: undefined, compartment: this });
  }

  /** What the compartment holds in `state`, or undefined when it isn't in it. */
  get(state: EditorState): Extension | undefined {
    const built = locate(state);
    if (!built) return undefined;
    const contents = contentsOf(state);
    if (contents.has(this)) return contents.get(this);
    let found: Extension | undefined;
    const walk = (ext: Extension) => {
      if (found) return;
      const node = treeOf(ext);
      if (node.compartment === this) return void (found = node.children?.[0]);
      // Into what a compartment holds now, as `flatten` does, so one swapped in is found.
      const held = node.compartment && contents.get(node.compartment);
      for (const child of held ? [held] : (node.children ?? [])) walk(child);
    };
    walk(built.root);
    return found;
  }

  /** `state` with the compartment holding `extension`, plugins in both keeping their state. */
  reconfigure(state: EditorState, extension: Extension): EditorState {
    const built = locate(state);
    if (!built)
      throw editorError(
        "core/cant-reconfigure",
        `"${this.name}" can't be reconfigured: this state wasn't made from an extension (createState or resolveExtension).`,
      );
    const contents = new Map(contentsOf(state)).set(this, extension);
    const { plugins } = resolveExtension(built.root, { schema: state.schema, compartments: contents, state });
    const outside = state.plugins.filter((p) => !built.plugins.includes(p));
    return state.reconfigure({ plugins: [...plugins, ...outside] });
  }

  /**
   * A command that swaps what the compartment holds in a transaction, for code that can dispatch but
   * doesn't own the state. Only facet values may change this way; it throws when plugins, keys, rules
   * or nodes would.
   */
  swap(extension: Extension): Command {
    return (state, dispatch) => {
      const built = locate(state);
      const held = this.get(state);
      if (!built || held === undefined || held === extension) return false;
      if (!swappedValues(built, new Map(contentsOf(state)).set(this, extension)))
        throw editorError(
          "core/cant-swap",
          `"${this.name}" can't be swapped in a transaction: it would change plugins, keys, rules, nodes or views. Reconfigure the state: compartment.reconfigure(state, extension).`,
        );
      dispatch?.(addSwap(state.tr, this, extension));
      return true;
    };
  }
}

/** `Compartment.define(name)`. */
export const defineCompartment = (name?: string): Compartment => Compartment.define(name);

/**
 * Every part in an extension tree, highest priority first, each once, where it is highest. A
 * compartment holds what `contents` gives it.
 */
export function flatten(extension: Extension, contents: ReadonlyMap<Compartment, Extension> = new Map()): Part[] {
  const out: { part: Part; priority: Priority; order: number }[] = [];
  const walk = (ext: Extension, inherited: Priority) => {
    const node = treeOf(ext);
    const priority = node.priority ?? inherited;
    for (const part of node.parts ?? []) out.push({ part, priority, order: out.length });
    const held = node.compartment && contents.get(node.compartment);
    for (const child of held ? [held] : (node.children ?? [])) walk(child, priority);
  };
  walk(extension, Priority.default);
  const seen = new Set<Part>();
  return out
    .sort((a, b) => b.priority - a.priority || a.order - b.order)
    .filter(({ part }) => !seen.has(part) && !!seen.add(part))
    .map((x) => x.part);
}

/** A UI framework's components that draw nodes and marks, by type name (`nodeComponents`). */
export interface Components {
  nodes: Readonly<Record<string, NodeComponent>>;
  marks: Readonly<Record<string, MarkComponent>>;
}

/** What an editor is made of, resolved from its extensions: ProseMirror's own schema and plugins. */
export interface ResolvedExtension<Nodes extends string = string, Marks extends string = string> {
  schema: Schema<Nodes, Marks>;
  plugins: Plugin[];
  /** Framework components that draw nodes and marks; the same objects while their contents are the same. */
  components: Components;
}

/** Options for `resolveExtension`. */
export interface ResolveExtensionOptions {
  /** The schema to use, which must hold the tree's nodes and marks. Made from them by default. */
  schema?: Schema | undefined;
  /** What each compartment holds, where it isn't what the tree gives it. */
  compartments?: ReadonlyMap<Compartment, Extension> | undefined;
  /** A state of the editor being reconfigured, whose plugins are reused where their parts are unchanged. */
  state?: EditorState | undefined;
}

type Bindings = Readonly<Record<string, Command | null>>;

/** What one configuration made, by part, for the next configuration of its editor to reuse. */
export interface ConfigurationOutput {
  /** The parts it was made from, highest priority first. */
  parts: readonly Part[];
  /** What each part made, with the facets it read. */
  plugins: ReadonlyMap<Part, PartOutput<Plugin>>;
  rules: ReadonlyMap<Part, PartOutput<InputRule>>;
  bindings: ReadonlyMap<Part, PartOutput<Bindings>>;
  /** Each keymap's plugin, with the bindings and the keys it kept. */
  keymaps: ReadonlyMap<Part, KeymapOutput>;
  /** The keys each command is bound to once higher keymaps' `null`s took theirs, for `keysOf`. */
  commandKeys: ReadonlyMap<Command, ReadonlySet<string>>;
  /** The one input-rules plugin and the one node-views plugin, with what each was made from. */
  rulesPlugin: { from: readonly InputRule[]; plugin: Plugin } | null;
  viewsPlugin: { from: Readonly<Record<string, NodeViewConstructor>>; plugin: Plugin } | null;
  components: Components;
}

/** A keymap's plugin, with the bindings it was made from and the keys it kept (null for all of them). */
interface KeymapOutput {
  from: Bindings;
  left: string | null;
  plugin: Plugin;
}

/** What a part made, with the inputs of the facets it read while making it. */
interface PartOutput<T> {
  out: readonly T[];
  read: ReadonlyMap<Facet<unknown, unknown>, readonly Part[]>;
}

const MODIFIERS: Record<string, string> = {
  a: "Alt",
  alt: "Alt",
  c: "Ctrl",
  ctrl: "Ctrl",
  control: "Ctrl",
  m: "Meta",
  cmd: "Meta",
  meta: "Meta",
  s: "Shift",
  shift: "Shift",
  // prosemirror-keymap's own test: `Mod` is a name for the platform's key, not a modifier of its own.
  mod: mac ? "Meta" : "Ctrl",
};

/** A key's name as prosemirror-keymap reads it, modifiers in one order: `Shift-Mod-Enter` and `Mod-Shift-Enter` are one key. */
function normalizeKey(name: string): string {
  const parts = name.split(/-(?!$)/);
  const key = parts.pop() ?? name;
  const mods = new Set(parts.map((p) => MODIFIERS[p.toLowerCase()] ?? p));
  return [...["Alt", "Ctrl", "Meta", "Shift"].filter((m) => mods.has(m)), key === "Space" ? " " : key].join("-");
}

const sameRecord = <T>(a: Readonly<Record<string, T>>, b: Readonly<Record<string, T>>) =>
  sameItems(Object.keys(a), Object.keys(b)) && Object.keys(a).every((k) => a[k] === b[k]);
const sameMap = <K, V>(a: ReadonlyMap<K, V>, b: ReadonlyMap<K, V>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
const NONE: Readonly<Record<string, never>> = Object.freeze({});
const NO_CONTENTS: ReadonlyMap<Compartment, Extension> = new Map();

/**
 * The schema and plugins an extension tree makes, for `EditorState.create`. Given a `schema`, the
 * tree's nodes and marks must already be in it. Given a `state`, the plugins its configuration made
 * are handed back where their parts are unchanged, so `state.reconfigure` keeps their state.
 */
export function resolveExtension<E extends Extension>(
  extension: E,
  { schema: existing, compartments = NO_CONTENTS, state }: ResolveExtensionOptions = {},
): ResolvedExtension<NodesOf<E>, MarksOf<E>> {
  const contents = state ? withSwaps(state, compartments) : compartments;
  const parts = flatten(extension, contents);
  const groups = byFacet(parts);
  const schema = existing ?? schemaOf(groups);
  if (existing) assertIn(existing, groups);
  const before = (state?.schema === schema && locate(state)) || null;
  // The same configuration again: its pluginList, the one that marks it and all, keep their state.
  if (before && before.root === extension && sameItems(before.made.parts, parts) && sameMap(before.contents, contents))
    return { schema: typed<E>(schema), plugins: [...before.plugins], components: before.made.components };
  const old = before?.made;
  const { values, ctx, once } = partMaker(schema, groups);
  const made = { plugins: new Map<Part, PartOutput<Plugin>>(), rules: new Map<Part, PartOutput<InputRule>>(), bindings: new Map<Part, PartOutput<Bindings>>() };
  const keymaps = new Map<Part, { from: Bindings; left: string | null; plugin: Plugin }>();
  const commandKeys = new Map<Command, Set<string>>();
  const pluginList: Plugin[] = [];
  const rules: InputRule[] = [];
  const views: Record<string, NodeViewConstructor> = {};
  const nodeComponentList: Record<string, NodeComponent> = {};
  const markComponentList: Record<string, MarkComponent> = {};
  // The one input-rules plugin goes where the highest rule is, so rules keep their place among pluginList.
  let rulesAt = -1;
  // Keys a keymap bound to `null`, which no lower keymap gets.
  const unbound = new Set<string>();
  for (const part of parts) {
    if (isInput(part, plugins)) {
      const source = part.value;
      pluginList.push(...once(old?.plugins.get(part), made.plugins, part, () => [typeof source === "function" ? source(ctx) : source].flat()));
    } else if (isInput(part, keymap)) {
      const source = part.value;
      const [bindings = NONE] = once(old?.bindings.get(part), made.bindings, part, () => [typeof source === "function" ? source(ctx) : source]);
      const resolved = resolveKeymap(bindings, old?.keymaps.get(part), unbound, commandKeys);
      keymaps.set(part, resolved);
      pluginList.push(resolved.plugin);
    } else if (isInput(part, inputRule)) {
      if (rulesAt < 0) rulesAt = pluginList.length;
      const source = part.value;
      rules.push(...once(old?.rules.get(part), made.rules, part, () => [typeof source === "function" ? source(ctx) : source].flat()));
    } else if (isInput(part, nodeViews)) {
      // A node has one view: the highest of its views and components.
      for (const [name, view] of Object.entries(part.value)) if (!(name in nodeComponentList)) views[name] ??= view;
    } else if (isInput(part, nodeComponents)) {
      const { name, component } = part.value;
      if (!(name in views)) nodeComponentList[name] ??= component;
    } else if (isInput(part, markComponents)) {
      markComponentList[part.value.name] ??= part.value.component;
    }
  }
  const rulesPlugin = resolveRules(old?.rulesPlugin ?? null, rules);
  if (rulesPlugin) pluginList.splice(rulesAt, 0, rulesPlugin.plugin);
  const viewsPlugin = resolveViews(old?.viewsPlugin ?? null, views);
  if (viewsPlugin) pluginList.push(viewsPlugin.plugin);
  pluginList.push(clickCount, transactionLog);
  const components = resolveComponents(old?.components, nodeComponentList, markComponentList);
  // A new configuration gets a new plugin to mark it, so its states are found to have its values.
  const built = configuration(
    values,
    extension,
    contents,
    compartments,
    { parts, ...made, keymaps, commandKeys, rulesPlugin, viewsPlugin, components },
    applySwaps,
  );
  pluginList.push(built.plugin);
  const out = firstOfEachKey(pluginList);
  built.plugins = out;
  return { schema: typed<E>(schema), plugins: out, components };
}

/**
 * What parts are made with: each facet's value (for plugins to read as they are made, and for
 * `facetValue` to hand back), the context that reads them, and `once`, which makes a part again only
 * when the inputs of a facet it read changed (a compartment's `reconfigure`).
 */
function partMaker(schema: Schema, groups: ReadonlyMap<Facet<unknown, unknown>, readonly Part[]>) {
  // Each facet's value, for plugins to read as they are made, and for `facetValue` to hand back.
  const values = new Map<Facet<unknown, unknown>, unknown>();
  for (const [facet, list] of groups) values.set(facet, facet.combine(list.map((p) => p.value)));
  // The facets read by the part being made, so it is made again when their inputs change (a
  // compartment's `reconfigure`), and handed back as it was otherwise.
  let reading: Map<Facet<unknown, unknown>, readonly Part[]> | null = null;
  const ctx: ExtensionContext = {
    schema,
    facet: <I, O>(facet: Facet<I, O>): O => {
      const f: Facet<unknown, unknown> = facet;
      reading?.set(f, groups.get(f) ?? []);
      return values.has(f) ? outputOf(facet, values.get(f)) : facet.default;
    },
  };
  /** What `part` makes: what it made last time while the facets it read are unchanged, recorded in `into`. */
  const once = <T>(had: PartOutput<T> | undefined, into: Map<Part, PartOutput<T>>, part: Part, make: () => T[]): readonly T[] => {
    if (!had || ![...had.read].every(([f, inputs]) => sameItems(inputs, groups.get(f) ?? []))) {
      const read = new Map<Facet<unknown, unknown>, readonly Part[]>();
      reading = read;
      try {
        had = { out: make(), read };
      } finally {
        reading = null;
      }
    }
    into.set(part, had);
    return had.out;
  };
  return { values, ctx, once };
}

/**
 * A keymap's plugin, for the keys no higher keymap took with a `null` (recorded in `unbound` for the
 * lower ones): the one it had while its bindings and what they leave out are the same. Records the
 * keys each command kept in `commandKeys`.
 */
function resolveKeymap(bindings: Bindings, had: KeymapOutput | undefined, unbound: Set<string>, commandKeys: Map<Command, Set<string>>): KeymapOutput {
  const kept = Object.entries(bindings).filter((entry): entry is [string, Command] => !!entry[1] && !unbound.has(normalizeKey(entry[0])));
  const left = kept.length === Object.keys(bindings).length ? null : kept.map(([key]) => key).join(" ");
  for (const [key, command] of kept) commandKeys.set(command, (commandKeys.get(command) ?? new Set()).add(key));
  for (const [key, command] of Object.entries(bindings)) if (command === null) unbound.add(normalizeKey(key));
  return had && had.from === bindings && had.left === left ? had : { from: bindings, left, plugin: composingKeymap(Object.fromEntries(kept)) };
}

/** The one input-rules plugin, the one it was while the rules are the same. */
function resolveRules(had: ConfigurationOutput["rulesPlugin"], rules: readonly InputRule[]): ConfigurationOutput["rulesPlugin"] {
  if (!rules.length) return null;
  return had && sameItems(had.from, rules) ? had : { from: rules, plugin: inputRulesPlugin({ rules }) };
}

/** The one node-views plugin, the one it was while the views are the same. */
function resolveViews(had: ConfigurationOutput["viewsPlugin"], views: Readonly<Record<string, NodeViewConstructor>>): ConfigurationOutput["viewsPlugin"] {
  if (!Object.keys(views).length) return null;
  return had && sameRecord(had.from, views) ? had : { from: views, plugin: new Plugin({ props: { nodeViews: views } }) };
}

/** The node and mark components: the same objects while nothing changed, so a framework doesn't redraw its node views. */
function resolveComponents(
  had: Components | undefined,
  nodeComponents: Record<string, NodeComponent>,
  markComponents: Record<string, MarkComponent>,
): Components {
  const nodes = Object.keys(nodeComponents).length ? nodeComponents : NONE;
  const marks = Object.keys(markComponents).length ? markComponents : NONE;
  return had && sameRecord(had.nodes, nodes) && sameRecord(had.marks, marks) ? had : { nodes, marks };
}

/**
 * `given` with the swaps made in `state`'s configuration and those before it (`compartment.swap`),
 * so an owner that reconfigures doesn't undo them, but for the compartments `given` reconfigures.
 */
function withSwaps(state: EditorState, given: ReadonlyMap<Compartment, Extension>): ReadonlyMap<Compartment, Extension> {
  const built = locate(state);
  if (!built) return given;
  let out: Map<Compartment, Extension> | null = null;
  for (const [compartment, extension] of contentsOf(state))
    if (extension !== built.given.get(compartment) && given.get(compartment) === built.given.get(compartment))
      (out ??= new Map(given)).set(compartment, extension);
  return out ?? given;
}

// An extension's node and mark names are in its type only, so the schema made from them can't be shown to have them.
const typed = <E extends Extension>(schema: Schema): Schema<NodesOf<E>, MarksOf<E>> => schema as Schema<NodesOf<E>, MarksOf<E>>;

/** A plugin with a `PluginKey` (history's) may be in a state once: keep the first of each. */
function firstOfEachKey(plugins: Plugin[]): Plugin[] {
  const seen = new Set<PluginKey>();
  return plugins.filter((p) => {
    const key = p.spec.key;
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The facets whose inputs only a new configuration applies. */
const builtinFacets: readonly Facet<never, unknown>[] = [
  nodeSpecs,
  markSpecs,
  nodeAttr,
  blockMarks,
  dispatchFilter,
  plugins,
  keymap,
  inputRule,
  nodeViews,
  nodeComponents,
  markComponents,
];

/** A compartment given other contents by a transaction: `compartment.swap`. */
const swapped = defineEffect<{ compartment: Compartment; extension: Extension }>();

/**
 * The facet values `built`'s tree has with `contents` in its compartments, or null when the change
 * reaches past facet values (plugins, keys, rules, nodes, views) or changes a facet a part read as
 * it was made, which only a new configuration makes.
 */
export function swappedValues(built: Built, contents: ReadonlyMap<Compartment, Extension>): Swapped | null {
  const groups = byFacet(flatten(built.root, contents));
  const before = byFacet(built.made.parts);
  for (const facet of builtinFacets) if (!sameItems(groups.get(facet) ?? [], before.get(facet) ?? [])) return null;
  // A part made from a facet's value (`ctx.facet`) would keep the old one: only a new configuration makes it again.
  for (const made of [built.made.plugins, built.made.rules, built.made.bindings])
    for (const { read } of made.values()) for (const [facet, inputs] of read) if (!sameItems(inputs, groups.get(facet) ?? [])) return null;
  const values = new Map<Facet<unknown, unknown>, unknown>();
  for (const [facet, list] of groups) values.set(facet, facet.combine(list.map((p) => p.value)));
  return { built, contents, values };
}

/** What `built`'s compartments hold after `tr`'s swaps: its marking plugin's state, which `facetValue` reads. */
function applySwaps(built: Built, tr: Transaction, value: Swapped | null): Swapped | null {
  let next = value;
  for (const { compartment, extension } of effectValues(tr, swapped))
    next = swappedValues(built, new Map(next?.contents ?? built.contents).set(compartment, extension)) ?? next;
  return next;
}

/** Add the effect that swaps what `compartment` holds for `extension`. Returns `tr`. */
export const addSwap = (tr: Transaction, compartment: Compartment, extension: Extension): Transaction =>
  skipHistory(addEffects(tr, swapped.of({ compartment, extension })));
