import { inputRules, type InputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { type DOMOutputSpec, type MarkSpec, type Node, type NodeSpec, Schema, type TagParseRule } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { type CommandCreator, type Extension, type Facet, type NodeAttrSpec, Priority } from "./extension";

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

const cache = new WeakMap<Schema, WeakMap<Facet, Plugin[]>>();
const ruleCacheOf = new WeakMap<Schema, WeakMap<Facet, InputRule[]>>();

/** What an editor is made of, resolved from its extensions. */
export interface Resolved {
  schema: Schema;
  plugins: Plugin[];
  commands: Record<string, CommandCreator>;
}

/**
 * The schema, plugins and commands an extension tree makes. Given a schema, it is used as is (an
 * editor's schema never changes once made), and the tree's own nodes and marks are not read.
 */
export function resolve(extension: Extension, existing?: Schema): Resolved {
  const facets = flatten(extension);
  const schema = existing ?? schemaOf(facets);
  const ctx = { schema };
  const plugins: Plugin[] = [];
  const commands: Record<string, CommandCreator> = {};
  const rules: InputRule[] = [];
  const nodeViews: Record<string, NodeViewConstructor> = {};
  // The one input-rules plugin goes where the highest rule is, so rules keep their place among plugins.
  let rulesAt = -1;
  // The same facet over the same schema makes the same plugins, so resolving again (after `use`)
  // keeps every plugin's state: a re-made history plugin would forget the undo stack.
  let made = cache.get(schema);
  if (!made) cache.set(schema, (made = new WeakMap()));
  const once = (facet: Facet, make: () => Plugin[]) => {
    let out = made.get(facet);
    if (!out) made.set(facet, (out = make()));
    return out;
  };
  let rulesMade = ruleCacheOf.get(schema);
  if (!rulesMade) ruleCacheOf.set(schema, (rulesMade = new WeakMap()));
  const ruleCache = (facet: Facet, make: () => InputRule[]) => {
    let out = rulesMade.get(facet);
    if (!out) rulesMade.set(facet, (out = make()));
    return out;
  };
  for (const facet of facets) {
    switch (facet.kind) {
      case "plugin":
        plugins.push(...once(facet, () => [facet.make(ctx)].flat()));
        break;
      case "keymap":
        plugins.push(...once(facet, () => [keymap(facet.keys)]));
        break;
      case "inputRule":
        if (rulesAt < 0) rulesAt = plugins.length;
        rules.push(...ruleCache(facet, () => [facet.make(ctx)].flat()));
        break;
      case "commands":
        for (const [name, make] of Object.entries(facet.commands)) commands[name] ??= make;
        break;
      case "nodeView":
        nodeViews[facet.name] ??= facet.view;
        break;
    }
  }
  if (rules.length) plugins.splice(rulesAt, 0, inputRules({ rules }));
  if (Object.keys(nodeViews).length) plugins.push(new Plugin({ props: { nodeViews } }));
  return { schema, plugins, commands };
}

function schemaOf(facets: Facet[]): Schema {
  const nodes = new Map<string, NodeSpec>();
  const marks = new Map<string, MarkSpec>();
  let topNode: string | undefined;
  const attrs: { type: string; attr: string; spec: NodeAttrSpec }[] = [];
  for (const facet of facets) {
    // The first (highest) definition of a name wins, so an app can replace an extension's node.
    if (facet.kind === "node" && !nodes.has(facet.name)) {
      nodes.set(facet.name, facet.spec);
      if (facet.topNode) topNode ??= facet.name;
    } else if (facet.kind === "mark" && !marks.has(facet.name)) marks.set(facet.name, facet.spec);
    else if (facet.kind === "nodeAttr") attrs.push(facet);
  }
  if (!topNode) topNode = nodes.has("doc") ? "doc" : undefined;
  if (!topNode) throw new Error("No top node: add defineDoc(), or a node spec with `topNode: true`.");
  if (!nodes.has("text")) throw new Error('No text node: add defineText(), or a node spec named "text".');
  for (const [name, spec] of nodes) {
    const own = attrs.filter((a) => a.type === name || (a.type === "*" && spec.group?.split(" ").includes("block")));
    if (own.length) nodes.set(name, withAttrs(spec, own));
  }
  // The top node first: Schema takes the first node as the top unless told otherwise.
  return new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks), topNode });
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
  const dom = "dom" in (out as object) ? (out as { dom: unknown }).dom : out;
  if (dom instanceof HTMLElement) for (const [k, v] of Object.entries(written)) dom.setAttribute(k, v);
  return out;
}
