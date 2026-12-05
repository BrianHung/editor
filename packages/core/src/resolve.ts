import { inputRules, type InputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { type DOMOutputSpec, type MarkSpec, type Node, type NodeSpec, type NodeType, Schema, type TagParseRule } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { type Extension, type Facet, type NodeAttrSpec, type NodeAttrTarget, Priority } from "./extension";

/** Every facet in an extension tree, highest priority first, in the order given within a priority. */
export function flatten(extension: Extension): Facet[] {
  const out: { facet: Facet; priority: Priority; order: number }[] = [];
  const walk = (ext: Extension, inherited: Priority) => {
    const priority = ext.priority ?? inherited;
    for (const facet of ext.facets ?? []) out.push({ facet, priority, order: out.length });
    for (const child of ext.children ?? []) walk(child, priority);
  };
  walk(extension, Priority.default);
  return out.sort((a, b) => b.priority - a.priority || a.order - b.order).map((x) => x.facet);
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
  byFacet: WeakMap<Facet, readonly unknown[]>;
  /** The combined input-rules and node-views plugins, with what they were made from. */
  rules?: { from: readonly InputRule[]; plugin: Plugin };
  views?: { from: Readonly<Record<string, NodeViewConstructor>>; plugin: Plugin };
  components?: Resolved["components"];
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
  const facets = flatten(extension);
  const schema = existing ?? schemaOf(facets);
  if (existing) assertIn(existing, facets);
  let made = madeFor.get(schema);
  if (!made) madeFor.set(schema, (made = { byFacet: new WeakMap() }));
  const once = <T>(facet: Facet, make: () => T[]): T[] => {
    let out = made.byFacet.get(facet) as T[] | undefined;
    if (!out) made.byFacet.set(facet, (out = make()));
    return out;
  };
  const ctx = { schema };
  const plugins: Plugin[] = [];
  const rules: InputRule[] = [];
  const nodeViews: Record<string, NodeViewConstructor> = {};
  const components = { node: {} as Record<string, unknown>, mark: {} as Record<string, unknown> };
  // The one input-rules plugin goes where the highest rule is, so rules keep their place among plugins.
  let rulesAt = -1;
  for (const facet of facets) {
    if (facet.kind === "plugin") plugins.push(...once(facet, () => [facet.make(ctx)].flat()));
    else if (facet.kind === "keymap") plugins.push(...once(facet, () => [keymap(facet.keys)]));
    else if (facet.kind === "inputRule") {
      if (rulesAt < 0) rulesAt = plugins.length;
      rules.push(...once(facet, () => [facet.make(ctx)].flat()));
    } else if (facet.kind === "nodeView") nodeViews[facet.name] ??= facet.view;
    else if (facet.kind === "component") components[facet.target][facet.name] ??= facet.component;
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
function assertIn(schema: Schema, facets: Facet[]) {
  for (const facet of facets) {
    const missing =
      (facet.kind === "node" && !schema.nodes[facet.name]) ||
      (facet.kind === "mark" && !schema.marks[facet.name]) ||
      (facet.kind === "nodeAttr" && typeof facet.type === "string" && facet.type !== "*" && !(facet.attr in (schema.nodes[facet.type]?.spec.attrs ?? {}))) ||
      (facet.kind === "nodeAttr" &&
        typeof facet.type === "function" &&
        Object.values(schema.nodes).some((type) => (facet.type as (t: NodeType) => boolean)(type) && !(facet.attr in (type.spec.attrs ?? {}))));
    if (missing)
      throw new Error(
        `"${"name" in facet ? facet.name : `${typeof facet.type === "string" ? facet.type : "(node test)"}.${facet.attr}`}" isn't in this editor's schema, which is fixed when the state is made. Add it to the editor's own extension.`,
      );
  }
}

function schemaOf(facets: Facet[]): Schema {
  const nodes = new Map<string, NodeSpec>();
  const marks = new Map<string, MarkSpec>();
  const attrs: { type: NodeAttrTarget; attr: string; spec: NodeAttrSpec }[] = [];
  for (const facet of facets) {
    // The first (highest) definition of a name wins, so an app can replace an extension's node.
    if (facet.kind === "node" && !nodes.has(facet.name)) nodes.set(facet.name, facet.spec);
    else if (facet.kind === "mark" && !marks.has(facet.name)) marks.set(facet.name, facet.spec);
    else if (facet.kind === "nodeAttr") attrs.push(facet);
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
