import { type InputRule, inputRules as inputRulesPlugin } from "prosemirror-inputrules";
import {
  type AttributeSpec,
  type MarkSpec,
  type NodeSpec,
  type NodeType,
  type Schema,
  DOMParser,
  DOMSerializer,
  Fragment,
  type Node,
  type ResolvedPos,
  Slice,
} from "prosemirror-model";
import { type Command, EditorState, Plugin, type PluginKey, type Transaction, Selection } from "prosemirror-state";
import type { NodeViewConstructor, EditorView } from "prosemirror-view";
import { editorError } from "./diagnostic";
import { announcements, correctionsAfter, measureCycle, transactionLog } from "./view";
import { clickCount, composingKeymap, mac } from "./dom";
import { inputRule } from "./commands";
import { assertIn, schemaOf } from "./schema";
import { Effect, effectValues } from "./transaction";
import {
  computeContext,
  type Dependency,
  type ExtensionContext,
  type Extension,
  facetValues,
  type Part,
  makeExtension,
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
  facetValue,
} from "./facet";

// The built-in facets, whose inputs make the schema, the plugins, the keymaps and the node views.

/** Plugins, or a function making each editor's own from its schema. */
export type PluginSource = Plugin | readonly Plugin[] | ((ctx: ExtensionContext) => Plugin | readonly Plugin[]);

/** ProseMirror plugins, highest precedence first. */
export const plugin = Facet.define<PluginSource>({ name: "plugin" });

/** Node views by node name, as ProseMirror's `nodeViews` prop. A node's highest view or component draws it. */
export const nodeViews = Facet.define<Readonly<Record<string, NodeViewConstructor>>>({ name: "nodeViews", static: true });

/** Filters that replace or drop a dispatched transaction before it applies, highest precedence first. */
export const dispatchFilter = Facet.define<(tr: Transaction, state: EditorState) => Transaction | null>({ name: "dispatchFilter" });

/**
 * Corrections that keep an invariant inside the transaction that would break it, as Wordgard's
 * `Correction`: each adds to `tr` the steps that restore it. They run on each of the editor's own
 * transactions as the view dispatches it, after the dispatch filters, so the fix is part of the
 * edit and undoes with it; a transaction applied without the view's dispatch (`state.apply`) is
 * corrected by a transaction appended to it, in the same undo event. A correction that only an edit needs checks `tr.docChanged`. Never on another peer's edit (`isRemoteTransaction`), which its own peer
 * corrected, nor on an undo or redo, which goes back to a document already corrected.
 */
export const correction = Facet.define<(tr: Transaction, state: EditorState) => void>({ name: "correction" });

/** @internal Marks, by name, that every node holding blocks allows as node marks. */
export const blockMark = Facet.define<readonly string[], readonly string[]>({
  combine: (lists) => [...new Set(lists.flat())],
  name: "blockMark",
  static: true,
});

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
export const nodeAttr = Facet.define<NodeAttrSpec>({ name: "nodeAttr", static: true });

/**
 * A facet's `combine` for records keyed by name: one record of them all, in precedence order. A name
 * given twice with two different values is a conflict, which throws a `RangeError`.
 */
const byName =
  <T>(facet: string) =>
  (records: readonly Readonly<Record<string, T>>[]): Readonly<Record<string, T>> => {
    const out: Record<string, T> = {};
    for (const record of records)
      for (const [name, value] of Object.entries(record)) {
        if (Object.hasOwn(out, name) && out[name] !== value)
          throw editorError("core/duplicate-name", `Two different values for "${name}" in ${facet}: give each name once.`, { kind: RangeError });
        out[name] = value;
      }
    return out;
  };

/**
 * Node specs by name: `nodeSpecs.of({ heading: spec })`, in the schema's order. A name given at a
 * higher precedence replaces the one at a lower (`Prec.high(nodeSpecs.of({ doc }))`); two different
 * specs for one name at one precedence throw a `RangeError`.
 */
export const nodeSpecs = Facet.define<Readonly<Record<string, NodeSpec>>, Readonly<Record<string, NodeSpec>>>({
  name: "nodeSpecs",
  combine: byName("nodeSpecs"),
  static: true,
});
/** Mark specs by name: `markSpecs.of({ strong: spec })`. Names replace and conflict as `nodeSpecs`' do. */
export const markSpecs = Facet.define<Readonly<Record<string, MarkSpec>>, Readonly<Record<string, MarkSpec>>>({
  name: "markSpecs",
  combine: byName("markSpecs"),
  static: true,
});

/** The component types a UI framework's package declares, by declaration merging. */
// biome-ignore lint/suspicious/noEmptyInterface: a framework's package fills it in, by declaration merging.
export interface ComponentTypes {}
/** What draws a node, as the framework declares it in `ComponentTypes`. */
export type NodeComponent = ComponentTypes extends { node: infer C } ? C : unknown;
/** What draws a mark, as the framework declares it in `ComponentTypes`. */
export type MarkComponent = ComponentTypes extends { mark: infer C } ? C : unknown;

/** A UI framework's components that draw nodes, by node name: `nodeComponents.of({ image: ImageView })`. Ranked with `nodeViews`; names replace and conflict as `nodeSpecs`' do. */
export const nodeComponents: Facet<Readonly<Record<string, NodeComponent>>, Readonly<Record<string, NodeComponent>>> = Facet.define({
  name: "nodeComponents",
  combine: byName("nodeComponents"),
  static: true,
});
/** A UI framework's components that draw marks, by mark name: `markComponents.of({ link: LinkView })`. */
export const markComponents: Facet<Readonly<Record<string, MarkComponent>>, Readonly<Record<string, MarkComponent>>> = Facet.define({
  name: "markComponents",
  combine: byName("markComponents"),
  static: true,
});

let compartmentCount = 0;

/** A part of the configuration that can change while the editor runs, as CodeMirror's: `of`, `reconfigure`, `get`. */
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
  of(extension: Extension): Extension {
    return makeExtension({ parts: null, children: [extension], level: undefined, compartment: this });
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

  /**
   * An effect that makes the compartment hold `extension`, as CodeMirror's `compartment.reconfigure`:
   * add it to any transaction (`Effect.add(tr, compartment.reconfigure(extension))`). Facet values
   * change as the transaction applies. Plugins, keys, rules and views change once the view's dispatch
   * settles the state (`dispatchTransaction`, `Editor.Root`; a view whose state you keep calls
   * `settle` from `@editor-components/core/binding`). Nodes and marks can't change: the schema is
   * fixed when the state is made. In a state without the compartment, the effect does nothing.
   */
  reconfigure(extension: Extension): Effect<unknown> {
    return reconfigured.of({ compartment: this, extension });
  }
}

/**
 * Every part in an extension tree, highest precedence first, each once, where it is highest: a
 * part, or the same object or function given to one facet again (a feature added twice, as
 * `history()` is in CodeMirror, gives its specs and plugins once). A compartment holds what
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
      const source = part.value;
      pluginList.push(...once(old?.plugins.get(part), made.plugins, part, () => [typeof source === "function" ? make(part, source) : source].flat()));
    } else if (isInput(part, keymap)) {
      const source = part.value;
      const [bindings = NONE] = once(old?.bindings.get(part), made.bindings, part, () => [typeof source === "function" ? make(part, source) : source]);
      const resolved = resolveKeymap(bindings, old?.keymaps.get(part), unbound, commandKeys);
      keymaps.set(part, resolved);
      pluginList.push(resolved.plugin);
    } else if (isInput(part, inputRule)) {
      if (rulesAt < 0) rulesAt = pluginList.length;
      const source = part.value;
      rules.push(...once(old?.rules.get(part), made.rules, part, () => [typeof source === "function" ? make(part, source) : source].flat()));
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
  pluginList.push(clickCount, transactionLog, measureCycle, announcements);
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
  // First, so its state, which `facetValue` reads, is applied before the plugins that read it in theirs.
  const corrects = (groups.get(correction) ?? []).length > 0;
  const out = firstOfEachKey([built.plugin, ...(corrects ? [correctionsAfter] : []), ...pluginList]);
  built.plugins = out;
  return { schema, plugins: out, components };
}

/**
 * What parts are made with: each facet's value (for `facetValue` to hand back, and for computed
 * inputs to read), `make`, which makes a plugin, keymap or rule part, and `once`, which makes a part
 * again only when the inputs of a facet it was computed from changed (a compartment's `reconfigure`).
 */
function partMaker(schema: Schema, groups: ReadonlyMap<Facet<unknown, unknown>, readonly Part[]>, previous?: ReadonlyMap<Facet<unknown, unknown>, unknown>) {
  const values = facetValues(schema, groups, madeFacets, previous);
  const ctx: ExtensionContext = { schema };
  const valueIn = (facet: Facet<unknown, unknown>) => (values.has(facet) ? values.get(facet) : facet.default);
  /** What a part given as a function makes: computed from its dependencies, or made for this editor from the schema. */
  const make = <T>(part: Part, source: (ctx: ExtensionContext) => T): T => source(part.computed ? computeContext(part.computed.deps, schema, valueIn) : ctx);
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
  const visit = (deps: readonly Dependency[]) => {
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
  dispatchFilter,
  correction,
  plugin,
  keymap,
  inputRule,
  nodeViews,
  nodeComponents,
  markComponents,
];

/** A compartment given other contents by a transaction: `compartment.reconfigure`. */
const reconfigured = Effect.define<{ compartment: Compartment; extension: Extension }>({ name: "reconfigured" });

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
 * `facetValue` reads. A change past facet values waits, `unsettled`, for `settle`.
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

/**
 * @internal 12 random hex characters, from `getRandomValues`, which works on plain-http pages too, where
 * `randomUUID` doesn't: an id for a block, a suggestion or an upload.
 */
export const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** @internal A leaf's text for `Node.textBetween`: its `leafText`, or a newline for the schema's line break. */
export const leafText = (leaf: Node): string => leaf.type.spec.leafText?.(leaf) ?? (leaf.type.spec.linebreakReplacement ? "\n" : "");

/** @internal Whether `$pos` is in a code textblock (`spec.code`), whose text is plain: no marks, input rules or rich paste. */
export const isInCode = ($pos: ResolvedPos): boolean => !!$pos.parent.type.spec.code;

/**
 * @internal `text` as a slice of paragraphs, a line each, blank lines kept: ProseMirror's plain-text paste
 * merges them. Open at both ends, so its first and last lines join the text around them. Empty in a
 * schema without paragraphs.
 */
export function textSlice(schema: Schema, text: string): Slice {
  const { paragraph } = schema.nodes;
  if (!paragraph) return Slice.empty;
  const lines = text.split(/\r\n?|\n/).map((line) => paragraph.create(null, line ? schema.text(line) : null));
  return new Slice(Fragment.from(lines), 1, 1);
}

/**
 * @internal Paste `slice` as one line of its text, for a one-line textblock such as a caption (in its
 * `handlePaste`): blocks pasted in it would carry its tail out as paragraphs. False when the slice
 * is inline already, which pastes as it is.
 */
export function pasteOneLine(view: EditorView, slice: Slice): boolean {
  if (!slice.content.firstChild?.isBlock) return false;
  const line = slice.content
    // A hard break is a line too, so its words stay apart.
    .textBetween(0, slice.content.size, "\n", (leaf) => leaf.type.spec.leafText?.(leaf) ?? "\n")
    .trim()
    .replace(/\s*\n\s*/g, " ");
  const tr = line ? view.state.tr.insertText(line) : view.state.tr.deleteSelection();
  view.dispatch(tr.setMeta("paste", true).setMeta("uiEvent", "paste").scrollIntoView());
  return true;
}

/*
 * Documents in and out: a node from a node, its JSON or HTML, and a node as HTML or text.
 */

/** Content: a ProseMirror node, its JSON, or HTML. */
export type Content = Node | Record<string, unknown> | string;

const isNode = (content: Content): content is Node => typeof content === "object" && "nodeSize" in content && typeof content.nodeSize === "number";

function dom(what: string): Document {
  if (typeof document === "undefined") throw editorError("core/no-dom", `${what} needs a DOM. On the server, pass the document as JSON instead.`);
  return document;
}

/**
 * A document in `schema` from a node, its JSON, or HTML (parsed by the schema's `parseDOM` rules,
 * so it needs a DOM). A node from another schema is carried over through its JSON when `schema` has
 * every type it uses; otherwise through its HTML, as a paste would bring it, so a block `schema`
 * lacks (a heading sent from a box that has them, drawn where there are none) comes in as the
 * nearest one it has, rather than throwing.
 */
export function parseContent(schema: Schema, content: Content): Node {
  if (typeof content === "string") {
    const el = dom("Parsing HTML").createElement("div");
    el.innerHTML = content;
    return DOMParser.fromSchema(schema).parse(el);
  }
  if (!isNode(content)) return schema.nodeFromJSON(content);
  if (content.type.schema === schema) return content;
  if (typesIn(content).every((name) => name in schema.nodes || name in schema.marks)) return schema.nodeFromJSON(content.toJSON());
  const el = dom("Carrying a node into a schema without all of its types").createElement("div");
  el.append(DOMSerializer.fromSchema(content.type.schema).serializeFragment(content.content));
  return DOMParser.fromSchema(schema).parse(el);
}

/** The names of the node and mark types in `node`, itself included. */
function typesIn(node: Node): string[] {
  const names = new Set([node.type.name]);
  node.descendants((child) => {
    names.add(child.type.name);
    for (const mark of child.marks) names.add(mark.type.name);
  });
  return [...names];
}

/*
 * Thin helpers over ProseMirror's EditorState: there is no editor object of ours. Make a state from
 * extensions, then use it as ProseMirror does.
 */

/** Options for `createState`. */
export interface CreateStateOptions {
  /** The schema, which must hold the extension's nodes and marks. Made from them by default. */
  schema?: Schema | undefined;
  /** The document. Defaults to an empty one. */
  content?: Content | undefined;
  /** Where the cursor starts. */
  selection?: "start" | "end" | undefined;
}

/** An `EditorState` with the schema and plugins `extension` makes. */
export function createState(extension: Extension, { schema: given, content, selection }: CreateStateOptions = {}): EditorState {
  const { schema, plugins } = resolveExtension(extension, { schema: given });
  const doc = content === undefined ? emptyDoc(schema) : parseContent(schema, content);
  if (selection === undefined) return EditorState.create({ schema, plugins, doc });
  return EditorState.create({ schema, plugins, doc, selection: selection === "end" ? Selection.atEnd(doc) : Selection.atStart(doc) });
}

function emptyDoc(schema: Schema): Node {
  const doc = schema.topNodeType.createAndFill();
  if (!doc)
    throw editorError("core/no-empty-doc", `"${schema.topNodeType.name}" can't be made empty: its content needs a node that can't be made by itself.`, {
      kind: RangeError,
    });
  return doc;
}

/** Replace the whole document, in one undoable step. */
export function setContent(content: Content): Command {
  return (state, dispatch) => {
    if (!dispatch) return true;
    const doc = parseContent(state.schema, content);
    const tr = state.tr.replaceWith(0, state.doc.content.size, doc.content);
    for (const [name, value] of Object.entries(doc.attrs)) if (value !== state.doc.attrs[name]) tr.setDocAttribute(name, value);
    dispatch(tr);
    return true;
  };
}

// Words, as CodeMirror's: the English at the call site is the key, so English needs no setup and no
// catalogue of keys; a translation is a facet input, so it reaches node views, `toDOM`, plugin views
// and announcements as well as React parts.

/** A translation: each English phrase, as the editor writes it, and what to show instead. */
export type Phrases = Readonly<Record<string, string>>;

/**
 * Translations, as CodeMirror's `EditorState.phrases`: `phrases.of({ Bold: "Fett" })`. The first
 * input that has a phrase wins, so a higher-precedence record overrides a lower one.
 */
export const phrases = Facet.define<Phrases>({ name: "phrases" });

const has = Object.prototype.hasOwnProperty;

/** @internal `english` in the first of `records` that translates it, with `insert` in place of `$1`, `$2`…. */
export function translate(records: readonly Phrases[], english: string, insert: readonly unknown[]): string {
  let text = english;
  for (const record of records) {
    const found = has.call(record, english) ? record[english] : undefined;
    if (found !== undefined) {
      text = found;
      break;
    }
  }
  if (!insert.length) return text;
  return text.replace(/\$(\$|\d*)/g, (marker, index: string) => {
    if (index === "$") return "$";
    const n = +(index || 1);
    return !n || n > insert.length ? marker : String(insert[n - 1]);
  });
}

/**
 * `english` as the editor of `state` says it: its translation in the `phrases` facet, else the
 * English. Further arguments replace `$1`, `$2`…, a lone `$` is `$1`, and `$$` is a dollar sign:
 * `phrase(state, "$1 of $2", 3, 12)`.
 */
export function phrase(state: EditorState, english: string, ...insert: unknown[]): string {
  return translate(facetValue(state, phrases), english, insert);
}
