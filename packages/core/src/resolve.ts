import { inputRules, type InputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { type DOMOutputSpec, type MarkSpec, type Node, type NodeSpec, Schema, type TagParseRule } from "prosemirror-model";
import { type Command, Plugin, type PluginKey } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import type { NodeAttrSpec, NodeAttrTarget } from "./builtins";
import { clickCount } from "./clicks";
import {
  type AnyFacet,
  type CompartmentRef,
  type Extension,
  type ExtensionContext,
  type MarksOf,
  type NodesOf,
  nodeOf,
  type Part,
  Priority,
} from "./extension";
import { transactionLog } from "./listen";
import { type Built, byFacet, type Facet, facets, facetsPlugin, type MarkComponent, type NodeComponent, outputOf, sameItems } from "./facet";

/**
 * Every part in an extension tree, highest priority first, in the order given within a priority.
 * A part that is in the tree more than once (the same extension added twice, or a facet's `enables`)
 * is kept once, where it is highest. A compartment holds what `contents` says it does now.
 */
export function flatten(extension: Extension, contents: ReadonlyMap<CompartmentRef, Extension> = new Map()): Part[] {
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

/** A UI framework's components that draw nodes and marks, by type name (`facets.nodeComponents`). */
export interface Components {
  nodes: Readonly<Record<string, NodeComponent>>;
  marks: Readonly<Record<string, MarkComponent>>;
}

/** What an editor is made of, resolved from its extensions: ProseMirror's own schema and plugins. */
export interface Resolved<Nodes extends string = string, Marks extends string = string> {
  schema: Schema<Nodes, Marks>;
  plugins: Plugin[];
  /** Framework components that draw nodes and marks; the same objects while their contents are the same. */
  components: Components;
}

/** Options for `resolve`. */
export interface ResolveOptions {
  /** What each compartment holds, where it isn't what the tree gives it (`compartment.reconfigure`). */
  compartments?: ReadonlyMap<CompartmentRef, Extension>;
}

/**
 * What has been made for one schema, so resolving again hands back the same plugins and they keep
 * their state. Every editor made from the extension with that schema shares them, so a plugin keeps
 * what changes per editor in its state or its `view()`, never in its closure.
 */
interface Made {
  /** What each part made, plugins or input rules. */
  byPart: {
    plugins: WeakMap<Part, PartMade<Plugin>>;
    rules: WeakMap<Part, PartMade<InputRule>>;
    keymaps: WeakMap<Part, PartMade<Readonly<Record<string, Command | null>>>>;
  };
  /** Each keymap's plugin, with the bindings and the keys it kept. */
  keymaps: WeakMap<Part, { from: Readonly<Record<string, Command | null>>; left: string; plugin: Plugin }>;
  /** The combined input-rules and node-views plugins, with what they were made from. */
  rules?: { from: readonly InputRule[]; plugin: Plugin };
  views?: { from: Readonly<Record<string, NodeViewConstructor>>; plugin: Plugin };
  components?: Components;
  /** The facets plugin, with the inputs and contents it was made from: a new configuration gets a new one, with fresh values. */
  facets?: { from: readonly Part[]; root: Extension; contents: ReadonlyMap<CompartmentRef, Extension>; built: Built };
}
/** What a part made, with the inputs of the static facets it read while making it. */
interface PartMade<T> {
  out: readonly T[];
  read: Map<AnyFacet, readonly Part[]>;
}
const madeFor = new WeakMap<Schema, Made>();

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
  mod: "Mod",
};

/** A key's name as prosemirror-keymap reads it, modifiers in one order: `Shift-Mod-Enter` and `Mod-Shift-Enter` are one key. */
function normalizeKey(name: string): string {
  const parts = name.split(/-(?!$)/);
  const key = parts.pop() ?? name;
  const mods = new Set(parts.map((p) => MODIFIERS[p.toLowerCase()] ?? p));
  return [...["Alt", "Ctrl", "Meta", "Mod", "Shift"].filter((m) => mods.has(m)), key === "Space" ? " " : key].join("-");
}

const sameRecord = <T>(a: Readonly<Record<string, T>>, b: Readonly<Record<string, T>>) =>
  sameItems(Object.keys(a), Object.keys(b)) && Object.keys(a).every((k) => a[k] === b[k]);
const sameMap = <K, V>(a: ReadonlyMap<K, V>, b: ReadonlyMap<K, V>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
const NONE: Readonly<Record<string, never>> = Object.freeze({});
const NO_CONTENTS: ReadonlyMap<CompartmentRef, Extension> = new Map();

/**
 * The schema and plugins an extension tree makes, for `EditorState.create` or any ProseMirror
 * setup. Given the schema of a running editor, the tree's nodes and marks must already be in it
 * (a state's schema never changes), and `resolve(more, state.schema).plugins` with
 * `state.reconfigure` changes a running editor's plugins. `reconfigure` carries a plugin's state
 * over by its key, and plugins are made once per schema, so resolving again hands back the same
 * plugin objects and even unkeyed plugins keep their state.
 *
 * As with nodes, the first (highest) definition wins: of two plugins with one key (two
 * `defineHistory()`s), the later is left out, so `union(defineHistory({ depth: 50 }), basic)` overrides.
 */
export function resolve<E extends Extension>(
  extension: E,
  existing?: Schema,
  { compartments = NO_CONTENTS }: ResolveOptions = {},
): Resolved<NodesOf<E>, MarksOf<E>> {
  const parts = flatten(extension, compartments);
  const groups = byFacet(parts);
  const schema = existing ?? schemaOf(groups);
  if (existing) assertIn(existing, groups);
  let made = madeFor.get(schema);
  if (!made) madeFor.set(schema, (made = { byPart: { plugins: new WeakMap(), rules: new WeakMap(), keymaps: new WeakMap() }, keymaps: new WeakMap() }));
  // Static values, for plugins to read as they are made, and for `facetValue` to hand back as they are.
  const statics = new Map<AnyFacet, unknown>();
  for (const [facet, list] of groups) if (!list.some((p) => p.get)) statics.set(facet, facet.combine(list.map((p) => p.value)));
  // The static facets read by the part being made, so it is made again when their inputs change
  // (a compartment's `reconfigure`), and handed back as it was otherwise.
  let reading: Map<AnyFacet, readonly Part[]> | null = null;
  const ctx: ExtensionContext = {
    schema,
    facet: <I, O>(facet: Facet<I, O>): O => {
      const f: AnyFacet = facet;
      reading?.set(f, groups.get(f) ?? []);
      if (statics.has(f)) return outputOf(facet, statics.get(f));
      if (groups.has(f)) throw new Error(`"${f.name}" has derived inputs, which need a state: read it with facetValue(state, …).`);
      return facet.default;
    },
  };
  const once = <T>(cache: WeakMap<Part, PartMade<T>>, part: Part, make: () => T[]): readonly T[] => {
    const had = cache.get(part);
    if (had && [...had.read].every(([f, inputs]) => sameItems(inputs, groups.get(f) ?? []))) return had.out;
    const read = new Map<AnyFacet, readonly Part[]>();
    reading = read;
    try {
      const out = make();
      cache.set(part, { out, read });
      return out;
    } finally {
      reading = null;
    }
  };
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
    if (isInput(part, facets.plugins)) {
      const source = part.value;
      plugins.push(...once(made.byPart.plugins, part, () => [typeof source === "function" ? source(ctx) : source].flat()));
    } else if (isInput(part, facets.keymaps)) {
      const source = part.value;
      const [bindings = NONE] = once(made.byPart.keymaps, part, () => [typeof source === "function" ? source(ctx) : source]);
      // A higher keymap's `null` takes its key from this one: the same plugin while what it leaves out is.
      const kept = Object.entries(bindings).filter(([key, command]) => command && !unbound.has(normalizeKey(key)));
      const left = kept.length === Object.keys(bindings).length ? "" : kept.map(([key]) => key).join(" ");
      let had = made.keymaps.get(part);
      if (!had || had.from !== bindings || had.left !== left)
        made.keymaps.set(
          part,
          (had = { from: bindings, left, plugin: keymap(Object.fromEntries(kept.filter((entry): entry is [string, Command] => !!entry[1]))) }),
        );
      plugins.push(had.plugin);
      for (const [key, command] of Object.entries(bindings)) if (command === null) unbound.add(normalizeKey(key));
    } else if (isInput(part, facets.inputRules)) {
      if (rulesAt < 0) rulesAt = plugins.length;
      const source = part.value;
      rules.push(...once(made.byPart.rules, part, () => [typeof source === "function" ? source(ctx) : source].flat()));
    } else if (isInput(part, facets.nodeViews)) {
      const { name, view } = part.value;
      views[name] ??= view;
    } else if (isInput(part, facets.nodeComponents)) {
      nodeComponents[part.value.name] ??= part.value.component;
    } else if (isInput(part, facets.markComponents)) {
      markComponents[part.value.name] ??= part.value.component;
    }
  }
  if (rules.length) {
    if (!made.rules || !sameItems(made.rules.from, rules)) made.rules = { from: rules, plugin: inputRules({ rules }) };
    plugins.splice(rulesAt, 0, made.rules.plugin);
  }
  const names = Object.keys(views);
  if (names.length) {
    let v = made.views;
    if (!v || !sameItems(Object.keys(v.from), names) || names.some((n) => v?.from[n] !== views[n]))
      made.views = v = { from: views, plugin: new Plugin({ props: { nodeViews: views } }) };
    plugins.push(v.plugin);
  }
  plugins.push(clickCount, transactionLog);
  // Last, so a derived input can read every other plugin's state.
  if (!made.facets || !sameItems(made.facets.from, parts) || made.facets.root !== extension || !sameMap(made.facets.contents, compartments))
    made.facets = { from: parts, root: extension, contents: compartments, built: facetsPlugin(groups, statics, extension, compartments) };
  const { built } = made.facets;
  plugins.push(built.plugin);
  const out = firstOfEachKey(plugins);
  built.plugins = out;
  // The same objects while nothing changed, so a framework doesn't redraw its node views.
  const nodes = Object.keys(nodeComponents).length ? nodeComponents : NONE;
  const marks = Object.keys(markComponents).length ? markComponents : NONE;
  if (!made.components || !sameRecord(made.components.nodes, nodes) || !sameRecord(made.components.marks, marks)) made.components = { nodes, marks };
  return { schema: typed<E>(schema), plugins: out, components: made.components };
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

type NodeAttr = { type: NodeAttrTarget; attr: string; spec: NodeAttrSpec };
/** Whether a part is an input to `facet`, and so holds a value of its input type. */
const isInput = <I>(part: Part, facet: Facet<I, unknown>): part is Part & { value: I } => part.facet === facet;

/** The inputs to a facet, in priority order. */
const valuesOf = <I>(groups: Map<AnyFacet, Part[]>, facet: Facet<I, unknown>): I[] =>
  (groups.get(facet) ?? []).flatMap((part) => (isInput(part, facet) ? [part.value] : []));

/** A running editor's schema can't grow: say so, rather than quietly leave a node out. */
function assertIn(schema: Schema, groups: Map<AnyFacet, Part[]>) {
  const fail = (what: string) => {
    throw new Error(`"${what}" isn't in this editor's schema, which is fixed when the state is made. Add it to the editor's own extension.`);
  };
  for (const { name } of valuesOf(groups, facets.nodes)) if (!schema.nodes[name]) fail(name);
  for (const { name } of valuesOf(groups, facets.marks)) if (!schema.marks[name]) fail(name);
  for (const { type, attr } of valuesOf(groups, facets.nodeAttrs)) {
    if (typeof type === "string" && type !== "*" && !(attr in (schema.nodes[type]?.spec.attrs ?? {}))) fail(`${type}.${attr}`);
    if (typeof type === "function" && Object.values(schema.nodes).some((t) => type(t) && !(attr in (t.spec.attrs ?? {})))) fail(`(node test).${attr}`);
  }
}

function schemaOf(groups: Map<AnyFacet, Part[]>): Schema {
  const nodes = new Map<string, NodeSpec>();
  const marks = new Map<string, MarkSpec>();
  // The first (highest) definition of a name wins, so an app can replace an extension's node.
  for (const { name, spec } of valuesOf(groups, facets.nodes)) if (!nodes.has(name)) nodes.set(name, spec);
  for (const { name, spec } of valuesOf(groups, facets.marks)) if (!marks.has(name)) marks.set(name, spec);
  const attrs = valuesOf(groups, facets.nodeAttrs);
  if (!nodes.has("doc")) throw new Error("No `doc` node: add defineDoc() from @editor-components/extensions, or a `doc` in defineNodes().");
  if (!nodes.has("text")) throw new Error("No `text` node: add defineText() from @editor-components/extensions, or a `text` in defineNodes().");
  // A test of node types needs the types: build the schema once without the attributes to ask it.
  const probe = attrs.some((a) => typeof a.type === "function") ? new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) }) : null;
  const applies = (a: NodeAttr, name: string, spec: NodeSpec) => {
    if (typeof a.type !== "function") return a.type === name || (a.type === "*" && !!spec.group?.split(" ").includes("block"));
    const type = probe?.nodes[name];
    return !!type && a.type(type);
  };
  for (const [name, spec] of nodes) {
    const own = attrs.filter((a) => applies(a, name, spec));
    if (own.length) nodes.set(name, withAttrs(spec, own));
  }
  const blockMarks = [...new Set(valuesOf<readonly string[]>(groups, facets.blockMarks).flat())];
  if (blockMarks.length) {
    // Which nodes hold blocks is known once the content expressions are read: ask a schema without them.
    const plain = new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) });
    for (const [name, spec] of nodes) {
      const type = plain.nodes[name];
      if (!type || type.isLeaf || type.inlineContent || spec.marks === "_") continue;
      nodes.set(name, { ...spec, marks: [...new Set([...(spec.marks ?? "").split(" ").filter(Boolean), ...blockMarks])].join(" ") });
    }
  }
  // The top node first: Schema takes the first node as the top unless told otherwise.
  return new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) });
}

/** A node spec with extra attributes, read in its parse rules and written by its toDOM. */
function withAttrs(spec: NodeSpec, extra: { attr: string; spec: NodeAttrSpec }[]): NodeSpec {
  const attrs = { ...spec.attrs };
  for (const { attr, spec: a } of extra) attrs[attr] = { default: a.default ?? null, ...(a.validate ? { validate: a.validate } : {}) };
  const read = (dom: HTMLElement) => {
    const out: Record<string, unknown> = {};
    for (const { attr, spec: a } of extra) {
      const value = a.parseDOM ? a.parseDOM(dom) : typeof a.toDOM === "string" ? dom.getAttribute(a.toDOM) : undefined;
      if (value !== undefined && value !== null) out[attr] = value;
    }
    return out;
  };
  const parseDOM = spec.parseDOM?.map(
    (rule): TagParseRule => ({
      ...rule,
      getAttrs: (dom) => {
        const base = rule.getAttrs ? rule.getAttrs(dom) : rule.attrs;
        if (base === false) return false;
        return { ...base, ...read(dom) };
      },
    }),
  );
  const own = spec.toDOM;
  const toDOM = own
    ? (node: Node): DOMOutputSpec => {
        const out = own(node);
        const written: Record<string, string> = {};
        for (const { attr, spec: a } of extra) {
          const value = node.attrs[attr];
          if (value === null || value === undefined || !a.toDOM) continue;
          if (typeof a.toDOM === "string") written[a.toDOM] = String(value);
          else for (const [k, v] of Object.entries(a.toDOM(value) ?? {})) written[k] = joinAttr(k, written[k], v);
        }
        return Object.keys(written).length ? addAttrs(out, written) : out;
      }
    : undefined;
  return { ...spec, attrs, ...(parseDOM ? { parseDOM } : {}), ...(toDOM ? { toDOM } : {}) };
}

/** The attributes object a DOMOutputSpec array may have second: a plain object, not a child spec or a DOM node. */
const isAttrsObject = (value: unknown): value is Record<string, string> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && !("nodeType" in value && value.nodeType);

/** A DOMOutputSpec written as an array: `["p", attrs?, ...content]`. */
const isArraySpec = (spec: DOMOutputSpec): spec is readonly [string, ...unknown[]] => Array.isArray(spec);

/** Merge attributes into a DOMOutputSpec's outer element (an array spec, or an element). */
function addAttrs(out: DOMOutputSpec, written: Record<string, string>): DOMOutputSpec {
  if (isArraySpec(out)) {
    const [tag, second, ...rest] = out;
    if (isAttrsObject(second)) return [tag, mergeAttrs(second, written), ...rest];
    return [tag, written, ...(second === undefined ? [] : [second]), ...rest];
  }
  if (typeof out !== "object" || out === null) return out;
  const dom = "dom" in out ? out.dom : out;
  if (typeof HTMLElement !== "undefined" && dom instanceof HTMLElement)
    for (const [k, v] of Object.entries(written)) dom.setAttribute(k, joinAttr(k, dom.getAttribute(k) ?? undefined, v));
  return out;
}

/** An attribute's value with another's added: styles join, so two attributes can each write one. */
const joinAttr = (name: string, before: string | undefined, value: string) => (name === "style" && before ? `${before}; ${value}` : value);

const mergeAttrs = (attrs: Record<string, string>, written: Record<string, string>) => {
  const out = { ...attrs };
  for (const [k, v] of Object.entries(written)) out[k] = joinAttr(k, out[k], v);
  return out;
};
