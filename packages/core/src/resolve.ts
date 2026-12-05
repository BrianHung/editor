import { inputRules, type InputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { type DOMOutputSpec, type MarkSpec, type Node, type NodeSpec, type NodeType, Schema, type TagParseRule } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { type Extension, type FacetInput, type NodeAttrSpec, type NodeAttrTarget, type Part, Priority } from "./extension";
import { facetsPlugin } from "./facet";

/**
 * Every part in an extension tree, highest priority first, in the order given within a priority.
 * A part that is in the tree more than once (the same extension added twice, or a facet's `enables`)
 * is kept once, where it is highest.
 */
export function flatten(extension: Extension): Part[] {
  const out: { part: Part; priority: Priority; order: number }[] = [];
  const walk = (ext: Extension, inherited: Priority) => {
    const priority = ext.priority ?? inherited;
    for (const part of ext.parts ?? []) out.push({ part, priority, order: out.length });
    for (const child of ext.children ?? []) walk(child, priority);
  };
  walk(extension, Priority.default);
  const seen = new Set<Part>();
  return out
    .sort((a, b) => b.priority - a.priority || a.order - b.order)
    .filter(({ part }) => !seen.has(part) && !!seen.add(part))
    .map((x) => x.part);
}

/** Components by node or mark name, from `defineComponent`. */
export type Components = Readonly<Record<string, unknown>>;

/** What an editor is made of, resolved from its extensions: ProseMirror's own schema and plugins. */
export interface Resolved {
  schema: Schema;
  plugins: Plugin[];
  /** Framework components that draw nodes and marks; the same objects while their contents are the same. */
  components: { nodes: Components; marks: Components };
}

/** What has been made for one schema, so resolving again hands back the same plugins and they keep their state. */
interface Made {
  byPart: WeakMap<Part, readonly unknown[]>;
  /** The combined input-rules and node-views plugins, with what they were made from. */
  rules?: { from: readonly InputRule[]; plugin: Plugin };
  views?: { from: Readonly<Record<string, NodeViewConstructor>>; plugin: Plugin };
  components?: Resolved["components"];
  /** The facets plugin, with the inputs it was made from: a new configuration gets a new one, with fresh values. */
  facets?: { from: readonly FacetInput[]; plugin: Plugin };
}
const madeFor = new WeakMap<Schema, Made>();

const sameItems = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const sameRecord = (a: Components, b: Components) => sameItems(Object.keys(a), Object.keys(b)) && Object.keys(a).every((k) => a[k] === b[k]);
const NONE: Components = Object.freeze({});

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
export function resolve(extension: Extension, existing?: Schema): Resolved {
  const parts = flatten(extension);
  const schema = existing ?? schemaOf(parts);
  if (existing) assertIn(existing, parts);
  let made = madeFor.get(schema);
  if (!made) madeFor.set(schema, (made = { byPart: new WeakMap() }));
  const once = <T>(part: Part, make: () => T[]): T[] => {
    let out = made.byPart.get(part) as T[] | undefined;
    if (!out) made.byPart.set(part, (out = make()));
    return out;
  };
  const ctx = { schema };
  const plugins: Plugin[] = [];
  const rules: InputRule[] = [];
  const nodeViews: Record<string, NodeViewConstructor> = {};
  const components = { node: {} as Record<string, unknown>, mark: {} as Record<string, unknown> };
  const facetInputs: FacetInput[] = [];
  // The one input-rules plugin goes where the highest rule is, so rules keep their place among plugins.
  let rulesAt = -1;
  for (const part of parts) {
    if (part.kind === "plugin") plugins.push(...once(part, () => [part.make(ctx)].flat()));
    else if (part.kind === "keymap") plugins.push(...once(part, () => [keymap(part.keys)]));
    else if (part.kind === "inputRule") {
      if (rulesAt < 0) rulesAt = plugins.length;
      rules.push(...once(part, () => [part.make(ctx)].flat()));
    } else if (part.kind === "nodeView") nodeViews[part.name] ??= part.view;
    else if (part.kind === "component") components[part.target][part.name] ??= part.component;
    else if (part.kind === "facet") facetInputs.push(part);
  }
  if (rules.length) {
    if (!made.rules || !sameItems(made.rules.from, rules)) made.rules = { from: rules, plugin: inputRules({ rules }) };
    plugins.splice(rulesAt, 0, made.rules.plugin);
  }
  const names = Object.keys(nodeViews);
  if (names.length) {
    let views = made.views;
    if (!views || !sameItems(Object.keys(views.from), names) || names.some((n) => views?.from[n] !== nodeViews[n]))
      made.views = views = { from: nodeViews, plugin: new Plugin({ props: { nodeViews } }) };
    plugins.push(views.plugin);
  }
  // Last, so a derived input can read every other plugin's state.
  if (facetInputs.length) {
    if (!made.facets || !sameItems(made.facets.from, facetInputs)) made.facets = { from: facetInputs, plugin: facetsPlugin(facetInputs) };
    plugins.push(made.facets.plugin);
  }
  // The same objects while nothing changed, so a framework doesn't redraw its node views.
  const nodes = Object.keys(components.node).length ? components.node : NONE;
  const marks = Object.keys(components.mark).length ? components.mark : NONE;
  if (!made.components || !sameRecord(made.components.nodes, nodes) || !sameRecord(made.components.marks, marks)) made.components = { nodes, marks };
  return { schema, plugins: firstOfEachKey(plugins), components: made.components };
}

/** Keyed plugins (`history$`, `trigger$`) may be in a state once: keep the first of each. */
function firstOfEachKey(plugins: Plugin[]): Plugin[] {
  const seen = new Set<string>();
  return plugins.filter((p) => {
    const key = (p as unknown as { key: string }).key;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** A running editor's schema can't grow: say so, rather than quietly leave a node out. */
function assertIn(schema: Schema, parts: Part[]) {
  for (const part of parts) {
    const missing =
      (part.kind === "node" && !schema.nodes[part.name]) ||
      (part.kind === "mark" && !schema.marks[part.name]) ||
      (part.kind === "nodeAttr" && typeof part.type === "string" && part.type !== "*" && !(part.attr in (schema.nodes[part.type]?.spec.attrs ?? {}))) ||
      (part.kind === "nodeAttr" &&
        typeof part.type === "function" &&
        Object.values(schema.nodes).some((type) => (part.type as (t: NodeType) => boolean)(type) && !(part.attr in (type.spec.attrs ?? {}))));
    if (missing)
      throw new Error(
        `"${"name" in part ? part.name : `${typeof part.type === "string" ? part.type : "(node test)"}.${part.attr}`}" isn't in this editor's schema, which is fixed when the state is made. Add it to the editor's own extension.`,
      );
  }
}

function schemaOf(parts: Part[]): Schema {
  const nodes = new Map<string, NodeSpec>();
  const marks = new Map<string, MarkSpec>();
  const attrs: { type: NodeAttrTarget; attr: string; spec: NodeAttrSpec }[] = [];
  for (const part of parts) {
    // The first (highest) definition of a name wins, so an app can replace an extension's node.
    if (part.kind === "node" && !nodes.has(part.name)) nodes.set(part.name, part.spec);
    else if (part.kind === "mark" && !marks.has(part.name)) marks.set(part.name, part.spec);
    else if (part.kind === "nodeAttr") attrs.push(part);
  }
  if (!nodes.has("doc")) throw new Error("No `doc` node: add defineDoc(), or a `doc` in defineNodes().");
  if (!nodes.has("text")) throw new Error('No text node: add defineText(), or a node spec named "text".');
  // A test of node types needs the types: build the schema once without the attributes to ask it.
  const probe = attrs.some((a) => typeof a.type === "function") ? new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) }) : null;
  const applies = (a: (typeof attrs)[number], name: string, spec: NodeSpec) =>
    typeof a.type === "function" ? a.type(probe!.nodes[name]!) : a.type === name || (a.type === "*" && !!spec.group?.split(" ").includes("block"));
  for (const [name, spec] of nodes) {
    const own = attrs.filter((a) => applies(a, name, spec));
    if (own.length) nodes.set(name, withAttrs(spec, own));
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
  const toDOM = spec.toDOM
    ? (node: Node): DOMOutputSpec => {
        const out = spec.toDOM!(node);
        const written: Record<string, string> = {};
        for (const { attr, spec: a } of extra) {
          const value = node.attrs[attr];
          if (value === null || value === undefined || !a.toDOM) continue;
          if (typeof a.toDOM === "string") written[a.toDOM] = String(value);
          else Object.assign(written, a.toDOM(value));
        }
        return Object.keys(written).length ? addAttrs(out, written) : out;
      }
    : undefined;
  return { ...spec, attrs, ...(parseDOM ? { parseDOM } : {}), ...(toDOM ? { toDOM } : {}) };
}

/** Merge attributes into a DOMOutputSpec's outer element (an array spec, or an element). */
function addAttrs(out: DOMOutputSpec, written: Record<string, string>): DOMOutputSpec {
  if (Array.isArray(out)) {
    const [tag, second, ...rest] = out as unknown as [string, ...unknown[]];
    const isAttrs = second && typeof second === "object" && !Array.isArray(second) && !(second as { nodeType?: number }).nodeType;
    return (
      isAttrs ? [tag, { ...(second as object), ...written }, ...rest] : [tag, written, ...(second === undefined ? [] : [second]), ...rest]
    ) as DOMOutputSpec;
  }
  if (typeof out !== "object" || out === null) return out;
  const dom = "dom" in out ? (out as { dom: unknown }).dom : out;
  if (dom instanceof HTMLElement) for (const [k, v] of Object.entries(written)) dom.setAttribute(k, v);
  return out;
}
