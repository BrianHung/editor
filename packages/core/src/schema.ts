import { type DOMOutputSpec, type MarkSpec, type Node, type NodeSpec, Schema, type TagParseRule } from "prosemirror-model";
import type { NodeAttrSpec, NodeAttrTarget } from "./builtins";
import { isDOMElement } from "./dom";
import type { AnyFacet, Part } from "./extension";
import { type Facet, facets, isInput } from "./facet";
import { editorError } from "./diagnostic";

type NodeAttr = { type: NodeAttrTarget; attr: string; spec: NodeAttrSpec };

/** The inputs to a facet, in priority order. */
const valuesOf = <I>(groups: Map<AnyFacet, Part[]>, facet: Facet<I, unknown>): I[] =>
  (groups.get(facet) ?? []).flatMap((part) => (isInput(part, facet) ? [part.value] : []));

/** A running editor's schema can't grow: say so, rather than quietly leave a node out. */
export function assertIn(schema: Schema, groups: Map<AnyFacet, Part[]>) {
  const fail = (what: string) => {
    throw editorError(
      "core/not-in-schema",
      `"${what}" isn't in this editor's schema, which is fixed when the state is made. Add it to the editor's own extension.`,
    );
  };
  for (const { name } of valuesOf(groups, facets.nodes)) if (!schema.nodes[name]) fail(name);
  for (const { name } of valuesOf(groups, facets.marks)) if (!schema.marks[name]) fail(name);
  for (const { type, attr } of valuesOf(groups, facets.nodeAttrs)) {
    if (typeof type === "string" && type !== "*" && !(attr in (schema.nodes[type]?.spec.attrs ?? {}))) fail(`${type}.${attr}`);
    if (typeof type === "function" && Object.values(schema.nodes).some((t) => type(t) && !(attr in (t.spec.attrs ?? {})))) fail(`(node test).${attr}`);
  }
}

/** The schema the nodes, marks and node attributes in `groups` make. */
export function schemaOf(groups: Map<AnyFacet, Part[]>): Schema {
  const nodes = new Map<string, NodeSpec>();
  const marks = new Map<string, MarkSpec>();
  // The first (highest) definition of a name wins, so an app can replace an extension's node.
  for (const { name, spec } of valuesOf(groups, facets.nodes)) if (!nodes.has(name)) nodes.set(name, spec);
  for (const { name, spec } of valuesOf(groups, facets.marks)) if (!marks.has(name)) marks.set(name, spec);
  // Code marks rank last, as prosemirror-schema-basic's `code` does, so they are always innermost:
  // HTML and Markdown write other marks around code, never inside it, where they would be its text.
  for (const [name, spec] of [...marks].filter(([, spec]) => spec.code)) {
    marks.delete(name);
    marks.set(name, spec);
  }
  excludeOnlyPresent(marks);
  const attrs = valuesOf(groups, facets.nodeAttrs);
  if (!nodes.has("doc"))
    throw editorError("core/no-doc-node", "No `doc` node: add defineDoc() from @editor-components/extensions, or a `doc` in defineNodes().");
  if (!nodes.has("text"))
    throw editorError("core/no-text-node", "No `text` node: add defineText() from @editor-components/extensions, or a `text` in defineNodes().");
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
  return new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) });
}

/**
 * Each mark's `excludes` cut to the marks and groups there are, so an extension can name one the
 * editor may not have (inline code excludes links, in an editor with or without them); ProseMirror
 * throws on a name it doesn't know. One left with none of its names excludes itself, as by default.
 */
function excludeOnlyPresent(marks: Map<string, MarkSpec>) {
  const known = new Set([...marks.keys(), ...[...marks.values()].flatMap((spec) => spec.group?.split(" ") ?? [])]);
  for (const [name, spec] of marks) {
    if (!spec.excludes || spec.excludes === "_") continue;
    const names = spec.excludes.split(" ").filter(Boolean);
    const kept = names.filter((n) => known.has(n));
    if (kept.length < names.length) marks.set(name, { ...spec, excludes: kept.length ? kept.join(" ") : name });
  }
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

/** `spec` with `attrs` on its outer element, an array spec's or an element's; a style joins the one it has. */
export function addAttrs(spec: DOMOutputSpec, attrs: Readonly<Record<string, string>>): DOMOutputSpec {
  if (isArraySpec(spec)) {
    const [tag, second, ...rest] = spec;
    if (isAttrsObject(second)) return [tag, mergeAttrs(second, attrs), ...rest];
    return [tag, { ...attrs }, ...(second === undefined ? [] : [second]), ...rest];
  }
  if (typeof spec !== "object" || spec === null) return spec;
  const dom = "dom" in spec ? spec.dom : spec;
  if (isDOMElement(dom)) for (const [k, v] of Object.entries(attrs)) dom.setAttribute(k, joinAttr(k, dom.getAttribute(k) ?? undefined, v));
  return spec;
}

/** An attribute's value with another's added: styles join, so two attributes can each write one. */
const joinAttr = (name: string, before: string | undefined, value: string) => (name === "style" && before ? `${before}; ${value}` : value);

const mergeAttrs = (attrs: Readonly<Record<string, string>>, written: Readonly<Record<string, string>>) => {
  const out = { ...attrs };
  for (const [k, v] of Object.entries(written)) out[k] = joinAttr(k, out[k], v);
  return out;
};
