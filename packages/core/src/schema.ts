import {
  DOMSerializer,
  type DOMOutputSpec,
  type MarkSpec,
  type Node,
  type NodeSpec,
  Schema,
  type TagParseRule,
  type Attrs,
  type AttributeSpec,
  Fragment,
  Mark,
} from "prosemirror-model";
import { blockMark, markSpecs, type NodeAttrSpec, nodeAttr, nodeSpecs, plugin } from "./extension";
import { isDOMElement } from "./dom";
import { markAttributes, nodeAttributes, resolveAttributes } from "./attributes";
import { Facet, isInput, type Part, type Extension, union } from "./facet";
import { editorError } from "./diagnostic";
import { Plugin } from "prosemirror-state";
import { changedRanges } from "./change";
import { allowDocChange, markDirect } from "./mode";
import { isRemoteTransaction, isHistoryTransaction } from "./origin";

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
  const marked = [...new Set(valuesOf<readonly string[]>(groups, blockMark).flat())];
  if (marked.length) {
    // Which nodes hold blocks is known once the content expressions are read: ask a schema without them.
    const plain = new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) });
    for (const [name, spec] of nodes) {
      const type = plain.nodes[name];
      if (!type || type.isLeaf || type.inlineContent || spec.marks === "_") continue;
      nodes.set(name, { ...spec, marks: [...new Set([...(spec.marks ?? "").split(" ").filter(Boolean), ...marked])].join(" ") });
    }
  }
  return withViewAttributes(nodes, marks, nodeAttributes.combine(valuesOf(groups, nodeAttributes)), markAttributes.combine(valuesOf(groups, markAttributes)));
}

/**
 * The schema, its nodes and marks drawn with the attributes the view gives them. Those are the view's
 * alone: the schema's serializer, which writes a document's HTML and what is copied, is the specs' own.
 */
function withViewAttributes(
  nodes: Map<string, NodeSpec>,
  marks: Map<string, MarkSpec>,
  nodeAttrs: ReturnType<typeof nodeAttributes.combine>,
  markAttrs: ReturnType<typeof markAttributes.combine>,
): Schema {
  const plainNodes = new Map(nodes);
  const plainMarks = new Map(marks);
  let drawn = false;
  for (const [name, spec] of nodes) {
    const own = spec.toDOM;
    const list = nodeAttrs[name];
    if (!own || !list) continue;
    drawn = true;
    nodes.set(name, { ...spec, toDOM: (node) => addAttrs(own(node), resolveAttributes(list, node)) });
  }
  for (const [name, spec] of marks) {
    const own = spec.toDOM;
    const list = markAttrs[name];
    if (!own || !list) continue;
    drawn = true;
    marks.set(name, { ...spec, toDOM: (mark, inline) => addAttrs(own(mark, inline), resolveAttributes(list, mark)) });
  }
  const schema = new Schema({ nodes: Object.fromEntries(nodes), marks: Object.fromEntries(marks) });
  if (drawn) {
    // DOMSerializer.fromSchema reads this cache, so HTML and the clipboard write what the specs do.
    const nodeFns: Record<string, (node: Node) => DOMOutputSpec> = { text: (node) => node.text ?? "" };
    for (const [name, spec] of plainNodes) if (spec.toDOM) nodeFns[name] = spec.toDOM;
    const markFns: Record<string, (mark: Mark, inline: boolean) => DOMOutputSpec> = {};
    for (const [name, spec] of plainMarks) if (spec.toDOM) markFns[name] = spec.toDOM;
    schema.cached.domSerializer = new DOMSerializer(nodeFns, markFns);
  }
  return schema;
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

/** @internal `spec` with `attrs` on its outer element, an array spec's or an element's; a style joins the one it has. */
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

/** An attribute's value with another's added: styles and classes join, so two attributes can each write one. */
const joinAttr = (name: string, before: string | undefined, value: string) =>
  !before ? value : name === "style" ? `${before}; ${value}` : name === "class" ? `${before} ${value}` : value;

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
 * @internal `make`, made once for each set of arguments (by identity), so a feature added twice with the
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

// ProseMirror types `node.attrs` as `{ [k: string]: any }`. A reader made from the specs reads them
// typed, without a cast at each site.

/** The types `validate` strings name. */
type Named = { string: string; number: number; boolean: boolean; null: null; undefined: undefined; object: object };

/** The types a `validate` string names: `"string|null"` is `string | null`. */
type Validated<V extends string> = V extends `${infer T}|${infer Rest}` ? Validated<T> | Validated<Rest> : V extends keyof Named ? Named[V] : unknown;

/** A literal default, widened: `""` is a string. A `null` default says nothing of later values. */
type Widened<D> = D extends string ? string : D extends number ? number : D extends boolean ? boolean : D extends null ? unknown : D;

/** One attribute's type: what its `validate` assertion or string names, else its default's type. */
type AttrType<S> = S extends { readonly validate: (value: unknown) => asserts value is infer T }
  ? T
  : S extends { readonly validate: infer V extends string }
    ? string extends V
      ? unknown
      : Validated<V>
    : S extends { readonly default: infer D }
      ? Widened<D>
      : unknown;

/** Attributes typed from their specs: `AttrsOf<typeof headingAttrs>` is `{ level: number }`. */
export type AttrsOf<A> = { readonly [K in keyof A]: AttrType<A[K]> };

/** A reader of a node's or mark's attributes, typed from the specs (written `as const`). It returns `attrs` as it is. */
export function attrsReader<const A extends Readonly<Record<string, AttributeSpec>>>(_attrs: A): (of: { readonly attrs: Attrs }) => AttrsOf<A> {
  return typedAttrs;
}

const typedAttrs = <A>(of: { readonly attrs: Attrs }): A => of.attrs as A;

// Marks on nodes other than text (a block suggested for deletion, a bold mention) are a part of a
// node that y-prosemirror and loro-prosemirror don't write to their replicas: they keep a node's
// type, attributes and content, and marks only on text. So a binding that keeps attributes is
// given each node's marks as an attribute too.

/**
 * Whether the document's replica keeps marks on blocks (a block suggested for deletion). A
 * collaboration binding whose replica can't hold them says false, and what would put
 * one there (a suggestion recorded as its blocks replaced) is refused. True by default.
 */
export const keepsBlockMarks = Facet.define<boolean, boolean>({ combine: (values) => values.every((keeps) => keeps), name: "keepsBlockMarks" });

/** The attribute a node's marks are written to. */
const ATTR = "nodeMarks";

/** A node's marks as the attribute holds them: their JSON, or null for none, which a binding doesn't write. */
const encoded = (marks: readonly Mark[]) => (marks.length ? marks.map((mark) => mark.toJSON()) : null);

/** The marks the attribute of `node` holds; one this schema doesn't know (a newer peer's) is left out. */
function decoded(schema: Schema, node: Node): Mark[] {
  const value: unknown = node.attrs[ATTR];
  if (!Array.isArray(value)) return [];
  return value.flatMap((json) => {
    try {
      return [schema.markFromJSON(json)];
    } catch {
      // `markFromJSON` throws a RangeError for a mark type this schema lacks or attrs it refuses.
      return [];
    }
  });
}

/** Whether the attribute of `node` says what its marks are. */
const agrees = (node: Node) => Mark.sameSet(node.marks, decoded(node.type.schema, node));

/**
 * For a collaboration binding whose replica keeps a node's attributes but not its marks
 * (y-prosemirror's, loro-prosemirror's): each node's marks go to an attribute as well, which the
 * binding carries. After this editor's own change, the attribute is written from the marks; after
 * one the binding drew (another peer's, or its undo manager's), the marks are put back from the
 * attribute. Either is appended before the binding writes the change, so a node's marks reach the
 * replica in the same write as the node.
 */
export function nodeMarksAsAttrs(): Extension {
  return union(
    nodeAttr.of({ type: (type) => !type.isText && type !== type.schema.topNodeType, attr: ATTR, default: null }),
    plugin.of(
      new Plugin({
        appendTransaction(transactions, _old, state) {
          if (!transactions.some((tr) => tr.docChanged)) return null;
          const drawn = (tr: (typeof transactions)[number]) => isRemoteTransaction(tr, state) || isHistoryTransaction(tr, state);
          const fromAttrs = changedRanges(transactions, drawn);
          const tr = state.tr;
          for (const { from, to } of changedRanges(transactions))
            state.doc.nodesBetween(from, to, (node, pos, parent) => {
              if (node.isText || agrees(node)) return;
              if (!fromAttrs.some((range) => range.from <= pos && pos < range.to)) {
                tr.setNodeAttribute(pos, ATTR, encoded(node.marks));
                return;
              }
              const marks = decoded(state.schema, node).filter((mark) => parent?.type.allowsMarkType(mark.type) !== false);
              for (const mark of node.marks) if (!mark.isInSet(marks)) tr.removeNodeMark(pos, mark);
              for (const mark of marks) if (!mark.isInSet(node.marks)) tr.addNodeMark(pos, mark);
              // A mark the attribute named that can't be here goes from the attribute too.
              const made = tr.doc.nodeAt(pos);
              if (made && !agrees(made)) tr.setNodeAttribute(pos, ATTR, encoded(marks));
            });
          // The marks' copy, not an edit: every mode lets it in as it is, in the undo event of the change it follows.
          return tr.docChanged ? markDirect(allowDocChange(tr)) : null;
        },
      }),
    ),
  );
}

/** `doc` with each node's marks put back from the attribute `nodeMarksAsAttrs` writes: a document read from a replica outside an editor. */
export function withNodeMarks(doc: Node): Node {
  const restore = (node: Node): Node => {
    if (node.isText) return node;
    const children: Node[] = [];
    node.forEach((child) => void children.push(restore(child)));
    const marks = node.attrs[ATTR] === undefined ? node.marks : decoded(node.type.schema, node);
    return node.type.create(node.attrs, Fragment.from(children), marks);
  };
  return restore(doc);
}
