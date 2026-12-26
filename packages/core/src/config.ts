import { type InputRule, inputRules as inputRulesPlugin } from "prosemirror-inputrules";
import type { Schema } from "prosemirror-model";
import { type Command, type EditorState, Plugin, type PluginKey, type Transaction } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { announcements, measureCycle, transactionLog } from "./view";
import { corrections } from "./correct";
import { clickCount, composingKeymap, controlKeys, mac } from "./dom";
import { viewEvents } from "./events";
import { inputRule } from "./commands";
import { assertIn, schemaOf } from "./schema";
import { effectValues } from "./transaction";
import {
  blockMark,
  type Compartment,
  correction,
  type MarkComponent,
  markComponents,
  markSpecs,
  type NodeComponent,
  nodeAttr,
  nodeComponents,
  nodeSpecs,
  nodeViews,
  plugin,
  reconfigured,
  rewrite,
} from "./extension";
import {
  computeInput,
  type Extension,
  facetValues,
  type Part,
  treeOf,
  Facet,
  isInput,
  sameItems,
  byFacet,
  type Built,
  type Swapped,
  swappedIn,
  configuration,
  locate,
  contentsOf,
  keymap,
} from "./facet";

/**
 * Every part in an extension tree, highest precedence first, each once, where it is highest: a
 * part, or the same object or function given to one facet again (a feature added twice, as
 * `history()` often is, gives its specs and plugins once). A compartment holds what
 * `contents` gives it. A name a record facet (`nodeSpecs`) has at a higher precedence is left out
 * of its records at lower ones, so `Prec.high(nodeSpecs.of({ doc }))` replaces the `doc` another
 * extension gives; at one precedence, two values for a name throw.
 */
export function flatten(extension: Extension, contents: ReadonlyMap<Compartment, Extension> = new Map()): Part[] {
  const out: { part: Part; level: number; order: number }[] = [];
  const walk = (ext: Extension, inherited: number) => {
    const node = treeOf(ext);
    const level = node.level ?? inherited;
    for (const part of node.parts ?? []) out.push({ part, level, order: out.length });
    const held = node.compartment && contents.get(node.compartment);
    for (const child of held ? [held] : (node.children ?? [])) walk(child, level);
  };
  // Prec.default's level.
  walk(extension, 2);
  const seen = new Set<Part>();
  const objects = new Map<Facet<unknown, unknown>, Set<unknown>>();
  /** Whether `part` is new: a part not seen, and not an object its facet has been given before. */
  const isNew = (part: Part) => {
    if (seen.has(part)) return false;
    seen.add(part);
    const { value } = part;
    if (part.computed || part.field || !((typeof value === "object" && value !== null) || typeof value === "function")) return true;
    const values = objects.get(part.facet) ?? new Set();
    objects.set(part.facet, values);
    return !values.has(value) && !!values.add(value);
  };
  // Each name of a record facet, with the level it is first given at.
  const names = new Map<Facet<unknown, unknown>, Map<string, number>>();
  return out
    .sort((a, b) => b.level - a.level || a.order - b.order)
    .filter(({ part }) => isNew(part))
    .map(({ part, level }) => {
      if (!byNameFacets.has(part.facet)) return part;
      const given = names.get(part.facet) ?? new Map<string, number>();
      names.set(part.facet, given);
      const record = Object.keys(recordOf(part));
      const hidden = record.filter((name) => (given.get(name) ?? level) > level);
      for (const name of record) if (!given.has(name)) given.set(name, level);
      return hidden.length ? without(part, hidden) : part;
    });
}

/** A record facet's input, which `byNameFacets` holds only facets of records for. */
const recordOf = (part: Part): Readonly<Record<string, unknown>> => part.value as Readonly<Record<string, unknown>>;

/** Parts with some names left out, one per part and names, so a configuration made again finds the same part. */
const shadowed = new WeakMap<Part, Map<string, Part>>();

function without(part: Part, hidden: readonly string[]): Part {
  const key = hidden.join("\n");
  const made = shadowed.get(part) ?? new Map<string, Part>();
  shadowed.set(part, made);
  let out = made.get(key);
  if (!out) {
    const value = Object.fromEntries(Object.entries(recordOf(part)).filter(([name]) => !hidden.includes(name)));
    out = { facet: part.facet, value };
    made.set(key, out);
  }
  return out;
}

/** A UI framework's components that draw nodes and marks, by type name (`nodeComponents`). */
export interface Components {
  nodes: Readonly<Record<string, NodeComponent>>;
  marks: Readonly<Record<string, MarkComponent>>;
}

/** What an editor is made of, resolved from its extensions: ProseMirror's own schema and plugins. */
export interface ResolvedExtension {
  schema: Schema;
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
  /** The parts it was made from, highest precedence first. */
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
export function resolveExtension(
  extension: Extension,
  { schema: existing, compartments = NO_CONTENTS, state }: ResolveExtensionOptions = {},
): ResolvedExtension {
  const contents = state ? withSwaps(state, compartments) : compartments;
  const parts = flatten(extension, contents);
  const groups = byFacet(parts);
  const schema = existing ?? schemaOf(groups);
  if (existing) assertIn(existing, groups);
  const before = (state?.schema === schema && locate(state)) || null;
  // The same configuration again: its pluginList, the one that marks it and all, keep their state.
  if (before && before.root === extension && sameItems(before.made.parts, parts) && sameMap(before.contents, contents))
    return { schema, plugins: [...before.plugins], components: before.made.components };
  const old = before?.made;
  const { values, make, once } = partMaker(schema, groups, before?.values);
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
    if (isInput(part, plugin)) {
      pluginList.push(...once(old?.plugins.get(part), made.plugins, part, () => [make(part)].flat()));
    } else if (isInput(part, keymap)) {
      const [bindings = NONE] = once(old?.bindings.get(part), made.bindings, part, () => [make(part)]);
      const resolved = resolveKeymap(bindings, old?.keymaps.get(part), unbound, commandKeys);
      keymaps.set(part, resolved);
      pluginList.push(resolved.plugin);
    } else if (isInput(part, inputRule)) {
      if (rulesAt < 0) rulesAt = pluginList.length;
      rules.push(...once(old?.rules.get(part), made.rules, part, () => [make(part)].flat()));
    } else if (isInput(part, nodeViews)) {
      // A node has one view: the highest of its views and components.
      for (const [name, view] of Object.entries(part.value)) if (!(name in nodeComponentList)) views[name] ??= view;
    } else if (isInput(part, nodeComponents)) {
      for (const [name, component] of Object.entries(part.value)) if (!(name in views)) nodeComponentList[name] ??= component;
    } else if (isInput(part, markComponents)) {
      Object.assign(markComponentList, part.value);
    }
  }
  const rulesPlugin = resolveRules(old?.rulesPlugin ?? null, rules);
  if (rulesPlugin) pluginList.splice(rulesAt, 0, rulesPlugin.plugin);
  const viewsPlugin = resolveViews(old?.viewsPlugin ?? null, views);
  if (viewsPlugin) pluginList.push(viewsPlugin.plugin);
  pluginList.unshift(controlKeys);
  pluginList.push(clickCount, viewEvents, transactionLog, measureCycle, announcements);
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
  // First, so its state, which `facet.get` reads, is applied before the plugins that read it in theirs.
  const corrects = (groups.get(correction) ?? []).length > 0;
  const out = firstOfEachKey([built.plugin, ...(corrects ? [corrections] : []), ...pluginList]);
  built.plugins = out;
  return { schema, plugins: out, components };
}

/**
 * What parts are made with: each facet's value (for `facet.get` to hand back, and for computed
 * inputs to read), `make`, which makes a plugin, keymap or rule part, and `once`, which makes a part
 * again only when the inputs of a facet it was computed from changed (a compartment's `reconfigure`).
 */
/** A computed part's input, of the type its facet's other inputs have: the parts of every facet are one list, which can't type each. */
const madeAs = <T>(input: unknown): T => input as T;

function partMaker(schema: Schema, groups: ReadonlyMap<Facet<unknown, unknown>, readonly Part[]>, previous?: ReadonlyMap<Facet<unknown, unknown>, unknown>) {
  const values = facetValues(schema, groups, madeFacets, previous);
  const valueIn = (facet: Facet<unknown, unknown>) => (values.has(facet) ? values.get(facet) : facet.default);
  /** What a part of a facet the configuration makes holds: its value, or, computed (`facet.compute`), made for this editor from its dependencies. */
  const make = <T>(part: Part & { value: T }): T => (part.computed ? madeAs<T>(computeInput(part.computed, schema, valueIn)) : part.value);
  /** What `part` makes: what it made last time while the facets it is computed from are unchanged, recorded in `into`. */
  const once = <T>(had: PartOutput<T> | undefined, into: Map<Part, PartOutput<T>>, part: Part, make: () => T[]): readonly T[] => {
    if (!had || ![...had.read].every(([f, inputs]) => sameItems(inputs, groups.get(f) ?? []))) had = { out: make(), read: readOf(part, groups) };
    into.set(part, had);
    return had.out;
  };
  return { values, make, once };
}

/** The inputs of every facet `part` is computed from, and of those they are computed from. */
function readOf(part: Part, groups: ReadonlyMap<Facet<unknown, unknown>, readonly Part[]>): Map<Facet<unknown, unknown>, readonly Part[]> {
  const read = new Map<Facet<unknown, unknown>, readonly Part[]>();
  const visit = (deps: readonly Facet.Dependency[]) => {
    for (const dep of deps) {
      if (!(dep instanceof Facet)) continue;
      if (read.has(dep)) continue;
      const inputs = groups.get(dep) ?? [];
      read.set(dep, inputs);
      for (const input of inputs) if (input.computed) visit(input.computed.deps);
    }
  };
  visit(part.computed?.deps ?? []);
  return read;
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
 * `given` with what transactions reconfigured in `state`'s configuration and those before it
 * (`compartment.reconfigure`), so an owner that resolves the tree again doesn't undo them, but for
 * the compartments `given` sets.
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

/** The record facets whose names a higher precedence takes from a lower one (`flatten`). */
const byNameFacets: ReadonlySet<Facet<unknown, unknown>> = new Set<Facet<never, unknown>>([nodeSpecs, markSpecs, nodeComponents, markComponents]);

/** The facets whose parts the configuration makes into plugins itself, so their computed inputs are computed there. */
const madeFacets: ReadonlySet<Facet<unknown, unknown>> = new Set<Facet<never, unknown>>([plugin, keymap, inputRule]);

/** The facets whose inputs only a new configuration applies. */
const builtinFacets: readonly Facet<never, unknown>[] = [
  nodeSpecs,
  markSpecs,
  nodeAttr,
  blockMark,
  rewrite,
  correction,
  plugin,
  keymap,
  inputRule,
  nodeViews,
  nodeComponents,
  markComponents,
];

/**
 * The facet values `built`'s tree has with `contents` in its compartments, or null when the change
 * reaches past facet values (plugins, keys, rules, nodes, views) or changes a facet a part read as
 * it was made, which only a new configuration makes.
 */
function swappedValues(
  built: Built,
  contents: ReadonlyMap<Compartment, Extension>,
  schema: Schema,
  previous: ReadonlyMap<Facet<unknown, unknown>, unknown>,
): Map<Facet<unknown, unknown>, unknown> | null {
  const groups = byFacet(flatten(built.root, contents));
  const before = byFacet(built.made.parts);
  for (const facet of builtinFacets) if (!sameItems(groups.get(facet) ?? [], before.get(facet) ?? [])) return null;
  // A part computed from a facet's value (`facet.compute`) would keep the old one: only a new configuration makes it again.
  for (const made of [built.made.plugins, built.made.rules, built.made.bindings])
    for (const { read } of made.values()) for (const [facet, inputs] of read) if (!sameItems(inputs, groups.get(facet) ?? [])) return null;
  return facetValues(schema, groups, madeFacets, previous);
}

/**
 * What `built`'s compartments hold after `tr`'s reconfigurations: its marking plugin's state, which
 * `facet.get` reads. A change past facet values waits, `unsettled`, for `settle`.
 */
function applySwaps(built: Built, tr: Transaction, value: Swapped | null): Swapped | null {
  let next = value;
  for (const { compartment, extension } of effectValues(tr, reconfigured)) {
    const contents = new Map(next?.contents ?? built.contents).set(compartment, extension);
    const values = next?.unsettled ? null : swappedValues(built, contents, tr.doc.type.schema, next?.values ?? built.values);
    next = { built, contents, values: values ?? next?.values ?? built.values, unsettled: !values };
  }
  return next;
}

/**
 * The framework components that draw `state`'s nodes and marks (`nodeComponents`,
 * `markComponents`), as its configuration resolved them: the same objects while they are the same.
 */
export const componentsOf = (state: EditorState): Components => locate(state)?.made.components ?? noComponents;

const noComponents: Components = { nodes: NONE, marks: NONE };

/**
 * `state`, with what its transactions' `compartment.reconfigure` asked for and facet values alone
 * couldn't give (plugins, keys, rules, views) made: a new configuration. The view's dispatch calls
 * it after applying a transaction; `state` itself when there is nothing to settle.
 */
export function settle(state: EditorState): EditorState {
  const built = locate(state);
  const swapped = built && swappedIn(state);
  if (!built || !swapped?.unsettled) return state;
  const { plugins } = resolveExtension(built.root, { schema: state.schema, compartments: swapped.contents, state });
  const outside = state.plugins.filter((p) => !built.plugins.includes(p));
  return state.reconfigure({ plugins: [...plugins, ...outside] });
}
