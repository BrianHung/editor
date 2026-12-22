import { type DOMOutputSpec, type MarkSpec, type Node, type NodeSpec, Schema, type TagParseRule } from "prosemirror-model";
import { blockMarks, markSpecs, type NodeAttrSpec, nodeAttr, nodeSpecs } from "./config";
import { isDOMElement } from "./dom";
import { type Facet, isInput, type Part } from "./facet";
import { editorError } from "./diagnostic";

/** The inputs to a facet, in priority order. */
const valuesOf = <I>(groups: Map<Facet<unknown, unknown>, Part[]>, facet: Facet<I, unknown>): I[] =>
  (groups.get(facet) ?? []).flatMap((part) => (isInput(part, facet) ? [part.value] : []));

/** A running editor's schema can't grow: say so, rather than quietly leave a node out. */
export function assertIn(schema: Schema, groups: Map<Facet<unknown, unknown>, Part[]>) {
  const fail = (what: string) => {
    throw editorError(
      "core/not-in-schema",
      `"${what}" isn't in this editor's schema, which is fixed when the state is made. Add it to the editor's own extension.`,
    );
  };
  for (const name of Object.keys(nodeSpecs.combine(valuesOf(groups, nodeSpecs)))) if (!schema.nodes[name]) fail(name);
  for (const name of Object.keys(markSpecs.combine(valuesOf(groups, markSpecs)))) if (!schema.marks[name]) fail(name);
  for (const { type, attr } of valuesOf(groups, nodeAttr)) {
    if (typeof type === "string" && type !== "*" && !(attr in (schema.nodes[type]?.spec.attrs ?? {}))) fail(`${type}.${attr}`);
    if (typeof type === "function" && Object.values(schema.nodes).some((t) => type(t) && !(attr in (t.spec.attrs ?? {})))) fail(`(node test).${attr}`);
  }
}

/** The schema the nodes, marks and node attributes in `groups` make. */
export function schemaOf(groups: Map<Facet<unknown, unknown>, Part[]>): Schema {
  // In precedence order; a name given twice with two specs throws (`nodeSpecs`' combine).
  const nodes = new Map<string, NodeSpec>(Object.entries(nodeSpecs.combine(valuesOf(groups, nodeSpecs))));
  const marks = new Map<string, MarkSpec>(Object.entries(markSpecs.combine(valuesOf(groups, markSpecs))));
  // Code marks rank last, as prosemirror-schema-basic's `code` does, so they are always innermost:
  // HTML and Markdown write other marks around code, never inside it, where they would be its text.
  for (const [name, spec] of [...marks].filter(([, spec]) => spec.code)) {
    marks.delete(name);
    marks.set(name, spec);
  }
  excludeOnlyPresent(marks);
  const attrs = valuesOf(groups, nodeAttr);
  if (!nodes.has("doc")) throw editorError("core/no-doc-node", "No `doc` node: add doc() from @editor-components/extensions, or a `doc` in nodeSpecs.of().");
  if (!nodes.has("text"))
    throw editorError("core/no-text-node", "No `text` node: add doc() from @editor-components/extensions, or a `text` in nodeSpecs.of().");
  // A test of node types needs the types: build the schema once without the attributes to ask it.
  const probe = attrs.some((a) => typeof a.type === "function") ? new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) }) : null;
  const applies = (a: NodeAttrSpec, name: string, spec: NodeSpec) => {
    if (typeof a.type !== "function") return a.type === name || (a.type === "*" && !!spec.group?.split(" ").includes("block"));
    const type = probe?.nodes[name];
    return !!type && a.type(type);
  };
  for (const [name, spec] of nodes) {
    const own = attrs.filter((a) => applies(a, name, spec));
    if (own.length) nodes.set(name, withAttrs(spec, own));
  }
  const marked = [...new Set(valuesOf<readonly string[]>(groups, blockMarks).flat())];
  if (marked.length) {
    // Which nodes hold blocks is known once the content expressions are read: ask a schema without them.
    const plain = new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) });
    for (const [name, spec] of nodes) {
      const type = plain.nodes[name];
      if (!type || type.isLeaf || type.inlineContent || spec.marks === "_") continue;
      nodes.set(name, { ...spec, marks: [...new Set([...(spec.marks ?? "").split(" ").filter(Boolean), ...marked])].join(" ") });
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
function withAttrs(spec: NodeSpec, extra: NodeAttrSpec[]): NodeSpec {
  const attrs = { ...spec.attrs };
  for (const a of extra) attrs[a.attr] = { default: a.default ?? null, ...(a.validate ? { validate: a.validate } : {}) };
  const read = (dom: HTMLElement) => {
    const out: Record<string, unknown> = {};
    for (const a of extra) {
      const value = a.parseDOM ? a.parseDOM(dom) : typeof a.toDOM === "string" ? dom.getAttribute(a.toDOM) : undefined;
      if (value !== undefined && value !== null) out[a.attr] = value;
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
        for (const a of extra) {
          const value = node.attrs[a.attr];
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

/** A level of `sameFor`'s cache: what comes after an argument, held weakly when it is an object. */
interface Level<T> {
  objects: WeakMap<object, Level<T>>;
  values: Map<unknown, Level<T>>;
  made?: { value: T };
}

const level = <T>(): Level<T> => ({ objects: new WeakMap(), values: new Map() });

/**
 * `make`, made once for each set of arguments (by identity), so a feature added twice with the
 * same options gives the configuration the same spec, which it takes once, where a spec made anew
 * would be a second value for its name.
 */
export function sameFor<A extends readonly unknown[], T>(make: (...args: A) => T): (...args: A) => T {
  const root = level<T>();
  return (...args) => {
    let at = root;
    for (const arg of args) {
      const isObject = (typeof arg === "object" && arg !== null) || typeof arg === "function";
      let next = isObject ? at.objects.get(arg) : at.values.get(arg);
      if (!next) {
        next = level<T>();
        if (isObject) at.objects.set(arg, next);
        else at.values.set(arg, next);
      }
      at = next;
    }
    at.made ??= { value: make(...args) };
    return at.made.value;
  };
}
