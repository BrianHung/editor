import { type InputRule, inputRules as inputRulesPlugin } from "prosemirror-inputrules";
import type { Schema } from "prosemirror-model";
import { type Command, type EditorState, Plugin, type PluginKey, type Transaction } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import * as builtin from "./builtins";
import type { MarkComponent, NodeComponent } from "./builtins";
import type { Compartment } from "./compartment";
import { composingKeymap } from "./composing";
import { transactionLog } from "./dispatch";
import { addEffects, effectValues, StateEffect } from "./effect";
import {
  type Built,
  byFacet,
  configuration,
  contentsOf,
  type Extension,
  type ExtensionContext,
  type Facet,
  isInput,
  locate,
  type MarksOf,
  type NodesOf,
  nodeOf,
  outputOf,
  type Part,
  Priority,
  sameItems,
  type Swapped,
} from "./facet";
import { inputRules } from "./input-rules";
import { clickCount } from "./view-internals";
import { mac } from "./platform";
import { assertIn, schemaOf } from "./schema";
import { skipHistory } from "./history";

/**
 * Every part in an extension tree, highest priority first, each once, where it is highest. A
 * compartment holds what `contents` gives it.
 */
export function flatten(extension: Extension, contents: ReadonlyMap<Compartment, Extension> = new Map()): Part[] {
  const out: { part: Part; priority: Priority; order: number }[] = [];
  const walk = (ext: Extension, inherited: Priority) => {
    const node = nodeOf(ext);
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
export interface Made {
  /** The parts it was made from, highest priority first. */
  parts: readonly Part[];
  /** What each part made, with the facets it read. */
  plugins: ReadonlyMap<Part, PartMade<Plugin>>;
  rules: ReadonlyMap<Part, PartMade<InputRule>>;
  bindings: ReadonlyMap<Part, PartMade<Bindings>>;
  /** Each keymap's plugin, with the bindings and the keys it kept. */
  keymaps: ReadonlyMap<Part, KeymapMade>;
  /** The keys each command is bound to once higher keymaps' `null`s took theirs, for `keysOf`. */
  commandKeys: ReadonlyMap<Command, ReadonlySet<string>>;
  /** The one input-rules plugin and the one node-views plugin, with what each was made from. */
  rulesPlugin: { from: readonly InputRule[]; plugin: Plugin } | null;
  viewsPlugin: { from: Readonly<Record<string, NodeViewConstructor>>; plugin: Plugin } | null;
  components: Components;
}

/** A keymap's plugin, with the bindings it was made from and the keys it kept (null for all of them). */
interface KeymapMade {
  from: Bindings;
  left: string | null;
  plugin: Plugin;
}

/** What a part made, with the inputs of the facets it read while making it. */
interface PartMade<T> {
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
  // The same configuration again: its plugins, the one that marks it and all, keep their state.
  if (before && before.root === extension && sameItems(before.made.parts, parts) && sameMap(before.contents, contents))
    return { schema: typed<E>(schema), plugins: [...before.plugins], components: before.made.components };
  const old = before?.made;
  const { values, ctx, once } = partMaker(schema, groups);
  const made = { plugins: new Map<Part, PartMade<Plugin>>(), rules: new Map<Part, PartMade<InputRule>>(), bindings: new Map<Part, PartMade<Bindings>>() };
  const keymaps = new Map<Part, { from: Bindings; left: string | null; plugin: Plugin }>();
  const commandKeys = new Map<Command, Set<string>>();
  const plugins: Plugin[] = [];
  const rules: InputRule[] = [];
  const views: Record<string, NodeViewConstructor> = {};
  const nodeComponents: Record<string, NodeComponent> = {};
  const markComponents: Record<string, MarkComponent> = {};
  // The one input-rules plugin goes where the highest rule is, so rules keep their place among plugins.
  let rulesAt = -1;
  // Keys a keymap bound to `null`, which no lower keymap gets.
  const unbound = new Set<string>();
  for (const part of parts) {
    if (isInput(part, builtin.plugins)) {
      const source = part.value;
      plugins.push(...once(old?.plugins.get(part), made.plugins, part, () => [typeof source === "function" ? source(ctx) : source].flat()));
    } else if (isInput(part, builtin.keymap)) {
      const source = part.value;
      const [bindings = NONE] = once(old?.bindings.get(part), made.bindings, part, () => [typeof source === "function" ? source(ctx) : source]);
      const keymap = resolveKeymap(bindings, old?.keymaps.get(part), unbound, commandKeys);
      keymaps.set(part, keymap);
      plugins.push(keymap.plugin);
    } else if (isInput(part, inputRules)) {
      if (rulesAt < 0) rulesAt = plugins.length;
      const source = part.value;
      rules.push(...once(old?.rules.get(part), made.rules, part, () => [typeof source === "function" ? source(ctx) : source].flat()));
    } else if (isInput(part, builtin.nodeViews)) {
      // A node has one view: the highest of its views and components.
      for (const [name, view] of Object.entries(part.value)) if (!(name in nodeComponents)) views[name] ??= view;
    } else if (isInput(part, builtin.nodeComponents)) {
      const { name, component } = part.value;
      if (!(name in views)) nodeComponents[name] ??= component;
    } else if (isInput(part, builtin.markComponents)) {
      markComponents[part.value.name] ??= part.value.component;
    }
  }
  const rulesPlugin = resolveRules(old?.rulesPlugin ?? null, rules);
  if (rulesPlugin) plugins.splice(rulesAt, 0, rulesPlugin.plugin);
  const viewsPlugin = resolveViews(old?.viewsPlugin ?? null, views);
  if (viewsPlugin) plugins.push(viewsPlugin.plugin);
  plugins.push(clickCount, transactionLog);
  const components = resolveComponents(old?.components, nodeComponents, markComponents);
  // A new configuration gets a new plugin to mark it, so its states are found to have its values.
  const built = configuration(
    values,
    extension,
    contents,
    compartments,
    { parts, ...made, keymaps, commandKeys, rulesPlugin, viewsPlugin, components },
    applySwaps,
  );
  plugins.push(built.plugin);
  const out = firstOfEachKey(plugins);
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
  const once = <T>(had: PartMade<T> | undefined, into: Map<Part, PartMade<T>>, part: Part, make: () => T[]): readonly T[] => {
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
function resolveKeymap(bindings: Bindings, had: KeymapMade | undefined, unbound: Set<string>, commandKeys: Map<Command, Set<string>>): KeymapMade {
  const kept = Object.entries(bindings).filter((entry): entry is [string, Command] => !!entry[1] && !unbound.has(normalizeKey(entry[0])));
  const left = kept.length === Object.keys(bindings).length ? null : kept.map(([key]) => key).join(" ");
  for (const [key, command] of kept) commandKeys.set(command, (commandKeys.get(command) ?? new Set()).add(key));
  for (const [key, command] of Object.entries(bindings)) if (command === null) unbound.add(normalizeKey(key));
  return had && had.from === bindings && had.left === left ? had : { from: bindings, left, plugin: composingKeymap(Object.fromEntries(kept)) };
}

/** The one input-rules plugin, the one it was while the rules are the same. */
function resolveRules(had: Made["rulesPlugin"], rules: readonly InputRule[]): Made["rulesPlugin"] {
  if (!rules.length) return null;
  return had && sameItems(had.from, rules) ? had : { from: rules, plugin: inputRulesPlugin({ rules }) };
}

/** The one node-views plugin, the one it was while the views are the same. */
function resolveViews(had: Made["viewsPlugin"], views: Readonly<Record<string, NodeViewConstructor>>): Made["viewsPlugin"] {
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
  builtin.nodeSpecs,
  builtin.markSpecs,
  builtin.nodeAttrs,
  builtin.blockMarks,
  builtin.dispatchFilters,
  builtin.plugins,
  builtin.keymap,
  inputRules,
  builtin.nodeViews,
  builtin.nodeComponents,
  builtin.markComponents,
];

/** A compartment given other contents by a transaction: `compartment.swap`. */
const swapped = StateEffect.define<{ compartment: Compartment; extension: Extension }>();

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
