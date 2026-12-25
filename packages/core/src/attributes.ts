import { type DOMOutputSpec, DOMSerializer, type Mark, type Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type MarkViewConstructor, type NodeViewConstructor } from "prosemirror-view";
import { changedMapping, changedRanges } from "./change";
import { plugin } from "./extension";
import { type Extension, Facet, sameItems } from "./facet";
import { addAttrs, isArraySpec, isAttrsObject } from "./schema";

/** Attributes for an element the view draws: `class` and `style` join with others'; any other is the first given. */
export type ViewAttributes = Readonly<Record<string, string | undefined>>;

/** Attributes for what `T` draws: fixed, or read from the node or mark itself. */
export type AttributesFor<T> = ViewAttributes | ((value: T) => ViewAttributes | null | undefined);

type ByName<T> = Readonly<Record<string, readonly AttributesFor<T>[]>>;

const gather = <T>(inputs: readonly Readonly<Record<string, AttributesFor<T>>>[]): ByName<T> => {
  const out: Record<string, AttributesFor<T>[]> = {};
  for (const input of inputs) for (const [name, attrs] of Object.entries(input)) (out[name] ??= []).push(attrs);
  return out;
};

const sameByName = <T>(a: ByName<T>, b: ByName<T>) => {
  const names = Object.keys(a);
  return names.length === Object.keys(b).length && names.every((name) => b[name] && sameItems(a[name] ?? [], b[name] ?? []));
};

/** Each node's parts, by node name: the `data-slot`s in its `toDOM` that `nodeAttributes` reach. */
type PartsByName = Readonly<Record<string, readonly string[]>>;

const nodePartsFacet = Facet.define<PartsByName, PartsByName>({
  name: "nodeParts",
  combine: (inputs) => {
    const out: Record<string, string[]> = {};
    for (const input of inputs)
      for (const [name, parts] of Object.entries(input)) {
        const list = (out[name] ??= []);
        for (const part of parts) if (!list.includes(part)) list.push(part);
      }
    return out;
  },
  compare: (a, b) => sameRecords(a, b, sameItems),
  // Defined before `drawing`, which reads it.
  enables: () => drawing(),
});

/** The plugin that draws the attributes, one for every facet that asks for it. */
const drawing = (): Extension =>
  (drawingPlugin ??= plugin.compute([nodeAttributes, markAttributes, nodeContextFacet, nodePartsFacet, drawnByFramework], (ctx) => {
    const byComponents = ctx.facet(drawnByFramework);
    const nodes = ctx.facet(nodeAttributes);
    return [
      ...viewAttributes(nodes, byComponents ? {} : ctx.facet(markAttributes), ctx.facet(nodeContextFacet)),
      ...(byComponents ? [] : partViews(ctx.facet(nodePartsFacet), nodes)),
    ];
  }));
let drawingPlugin: Extension | undefined;

/**
 * For a UI framework's binding that draws marks and the nodes with parts (`nodeParts`) with its own
 * components, which add their attributes (`attributedMarkSpec`, `attributedNodeSpec`): the view then
 * gets no mark or node views from `markAttributes` and `nodeParts`.
 * `Editor.Root` and `ownedView()` in `@editor-components/react` give it.
 */
export const drawnByFramework: Facet<boolean, boolean> = Facet.define({
  name: "drawnByFramework",
  combine: (values) => values.some(Boolean),
  enables: drawing,
});

/**
 * Attributes the view gives each node's element, by node name, as a function of the node or fixed:
 * `nodeAttributes.of({ heading: (node) => ({ class: node.attrs.level === 1 ? "text-3xl" : "text-xl" }) })`.
 * A node view's own parts are named by their `data-slot` (`"code-header"`). They are the view's,
 * drawn as node decorations: the HTML a document is written as, and what is copied, leaves them out.
 * Classes from several extensions join, so a style adds to a node's classes rather than replacing
 * them, and a compartment can swap them while the editor runs.
 */
export const nodeAttributes: Facet<Readonly<Record<string, AttributesFor<Node>>>, ByName<Node>> = Facet.define({
  name: "nodeAttributes",
  combine: gather,
  compare: sameByName,
  enables: drawing,
});

/**
 * Attributes the view gives each mark's element, by mark name, as `nodeAttributes` gives nodes':
 * `markAttributes.of({ link: { class: "underline" } })`. A mark given some is drawn by a mark view
 * of the view's own, its `toDOM` with them added, or, where a UI framework draws marks
 * (`drawnByFramework`), by the framework's component.
 */
export const markAttributes: Facet<Readonly<Record<string, AttributesFor<Mark>>>, ByName<Mark>> = Facet.define({
  name: "markAttributes",
  combine: gather,
  compare: sameByName,
  enables: drawing,
});

/**
 * Attributes for what plugins draw over the text, by the name each plugin gives its decoration or
 * widget: `decorationAttributes.of({ comment: { class: "bg-yellow-100 data-active:bg-yellow-200" } })`.
 * A plugin names its own in its docs (`"comment"`, `"inactive-selection"`, `"collaborator-caret"`)
 * and draws them with `decorationAttributesOf`. Classes and styles from several extensions join.
 */
export const decorationAttributes: Facet<Readonly<Record<string, ViewAttributes>>, Readonly<Record<string, Readonly<Record<string, string>>>>> = Facet.define({
  name: "decorationAttributes",
  combine: (inputs) => {
    const out: Record<string, Record<string, string>> = {};
    for (const input of inputs) for (const [name, attrs] of Object.entries(input)) joinAttributes((out[name] ??= {}), attrs);
    return out;
  },
  compare: (a, b) => sameRecords(a, b, (x, y) => sameRecords(x, y, (v, w) => v === w)),
});

/**
 * Attributes for the editable element the view draws the document in, fixed or read from the
 * state: `contentAttributes.of({ class: "prose outline-none" })`. Classes and styles from several
 * extensions join, through ProseMirror's own `attributes` prop, so they join a plugin's too.
 */
export const contentAttributes: Facet<AttributesFor<EditorState>> = Facet.define({
  name: "contentAttributes",
  compare: sameItems,
  enables: (self) =>
    plugin.compute([self], (ctx) => {
      const list = ctx.facet(self);
      return list.length ? new Plugin({ props: { attributes: (state) => resolveAttributes(list, state) } }) : [];
    }),
});

const sameRecords = <T>(a: Readonly<Record<string, T>>, b: Readonly<Record<string, T>>, same: (x: T, y: T) => boolean) => {
  const names = Object.entries(a);
  return (
    names.length === Object.keys(b).length &&
    names.every(([name, x]) => {
      const y = b[name];
      return y !== undefined && same(x, y);
    })
  );
};

/** `own`, the attributes a plugin gives its decoration `name`, with those the editor's `decorationAttributes` give it. */
export const decorationAttributesOf = (state: EditorState, name: string, own: Readonly<Record<string, string>> = {}): Record<string, string> =>
  joinAttributes({ ...own }, decorationAttributes.get(state)[name]);

const nodeContextFacet = Facet.define<true, boolean>({ name: "nodeContext", combine: (inputs) => inputs.length > 0, enables: drawing });

/**
 * Where each block sits, on its element as `data-*` attributes for a style to select by, the
 * view's alone as `nodeAttributes` are:
 * - `data-in`: the nodes it is in, nearest first (`"list-item bullet-list"`); none at the top;
 * - `data-depth`: how many of those are of its own type, for a list in a list; none when it is 0;
 * - `data-first` and `data-last`: on its parent's first and last child;
 * - `data-after`: the block before it, with its level where it has one (`heading-2`), so
 *   `data-[after^=heading]` is "after any heading" and `data-[after=heading-2]` "after a second-level one".
 *
 * A node is named in kebab-case (`bullet-list` for `bullet_list`), as a CSS selector can then match
 * the name whole where Tailwind reads `_` as a space.
 */
export const nodeContext = (): Extension => nodeContextInput;
const nodeContextInput = nodeContextFacet.of(true);

/** The attributes the editor's `markAttributes` give `mark`, for a mark view or component of a framework's own. */
export const markAttributesOf = (state: EditorState, mark: Mark): Record<string, string> => resolveAttributes(markAttributes.get(state)[mark.type.name], mark);

/**
 * What a mark given view attributes is drawn as: its `toDOM`, or a span where it has none, with the
 * attributes `list` gives it. The view's own mark views draw by it, and so does a framework's
 * component for such a mark, so a look reaches a mark whichever draws it.
 */
export function attributedMarkSpec(mark: Mark, inline: boolean, list: readonly AttributesFor<Mark>[] | undefined): DOMOutputSpec {
  // prosemirror-view needs a mark's toDOM to draw it at all.
  return addAttrs(mark.type.spec.toDOM?.(mark, inline) ?? ["span", 0], resolveAttributes(list, mark));
}

/** The decorations drawn: those on the document's own children, and those deeper. */
interface Drawn {
  readonly top: DecorationSet;
  readonly nested: DecorationSet;
}

function viewAttributes(nodes: ByName<Node>, marks: ByName<Mark>, context: boolean): Plugin[] {
  // A key of its own, so a look swapped in draws afresh: a state keeps the field of a key it had.
  const key = new PluginKey<Drawn>("viewAttributes");
  const markViews: Record<string, MarkViewConstructor> = {};
  for (const [name, list] of Object.entries(marks))
    markViews[name] = (mark, view, inline) => {
      const { dom, contentDOM } = DOMSerializer.renderSpec(view.dom.ownerDocument, attributedMarkSpec(mark, inline, list));
      return { dom, contentDOM: contentDOM ?? dom };
    };
  const drawsNodes = context || Object.keys(nodes).length > 0;
  /** Each node from `from` to `to`, and each around them, with the attributes it is given: the document's children's apart. */
  const draw = (doc: Node, from: number, to: number) => {
    const top: Decoration[] = [];
    const nested: Decoration[] = [];
    doc.nodesBetween(from, to, (node, pos, parent, index) => {
      if (node.isText) return false;
      const attrs = resolveAttributes(nodes[node.type.name], node);
      if (context && node.isBlock && parent) Object.assign(attrs, contextOf(doc, pos, node, parent, index));
      if (Object.keys(attrs).length) (parent === doc ? top : nested).push(Decoration.node(pos, pos + node.nodeSize, attrs));
      return true;
    });
    return { top, nested };
  };
  const drawing = new Plugin<Drawn>({
    key,
    state: {
      init: (_, { doc }) => {
        if (!drawsNodes) return { top: DecorationSet.empty, nested: DecorationSet.empty };
        const { top, nested } = draw(doc, 0, doc.content.size);
        return { top: DecorationSet.create(doc, top), nested: DecorationSet.create(doc, nested) };
      },
      apply: (tr, drawn) => {
        if (!tr.docChanged || !drawsNodes) return drawn;
        const mapping = changedMapping(tr);
        let top = drawn.top.map(mapping, tr.doc);
        let nested = drawn.nested.map(mapping, tr.doc);
        for (const range of changedRanges([tr])) {
          const [from, to] = drawnAgain(tr.doc, range, context);
          // The nodes in the range and those around it, which hold what changed.
          const stale = (set: DecorationSet) =>
            set.find(from, to).filter((deco) => (deco.from >= from && deco.to <= to) || (deco.from <= from && deco.to >= to));
          const fresh = draw(tr.doc, from, to);
          top = top.remove(stale(top)).add(tr.doc, fresh.top);
          nested = nested.remove(stale(nested)).add(tr.doc, fresh.nested);
        }
        return { top, nested };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.nested,
      ...(Object.keys(markViews).length ? { markViews } : {}),
    },
  });
  // The document's children's decorations are a set of their own, which holds nothing for any child
  // to draw inside it. Its `forChild` says so at once: prosemirror-view asks it for each child, and
  // the set's own answer reads every decoration it holds to find none, a document's length squared.
  const children = new Plugin({ props: { decorations: (state) => onlyOwn(key.getState(state)?.top) } });
  return [drawing, children];
}

const owned = new WeakMap<DecorationSet, DecorationSet>();

/** `set`, which holds only decorations on the document's own children, answering that it has none inside any. */
function onlyOwn(set: DecorationSet | undefined): DecorationSet | undefined {
  if (!set || set === DecorationSet.empty) return set;
  let own = owned.get(set);
  if (!own) {
    const answering: DecorationSet = Object.create(set, { forChild: { value: () => DecorationSet.empty } });
    owned.set(set, answering);
    own = answering;
  }
  return own;
}

/**
 * The nodes whose attributes a change from `from` to `to` can change: those it is in, and inside
 * the innermost node holding it whole, the children it touches. Where blocks know where they sit
 * (`nodeContext`), the child either side too, whose `data-after`, `data-first` or `data-last` it
 * can change; a change in a textblock's text changes none.
 */
function drawnAgain(doc: Node, { from, to }: { from: number; to: number }, context: boolean): [number, number] {
  const $from = doc.resolve(from);
  const $to = doc.resolve(to);
  const depth = $from.sharedDepth(to);
  const parent = $from.node(depth);
  if (depth && (parent.inlineContent || !context)) return [$from.before(depth), $from.after(depth)];
  if (!parent.childCount) return [from, to];
  let first = Math.min($from.index(depth), parent.childCount - 1);
  let last = Math.min(Math.max(first, $to.indexAfter(depth) - 1), parent.childCount - 1);
  if (context) {
    first = Math.max(0, first - 1);
    last = Math.min(parent.childCount - 1, last + 1);
  }
  let start = $from.start(depth);
  for (let i = 0; i < first; i++) start += parent.child(i).nodeSize;
  let end = start;
  for (let i = first; i <= last; i++) end += parent.child(i).nodeSize;
  return [start, end];
}

/** A node type's name as `data-in` and `data-after` write it: kebab-case, which a CSS class can match whole (Tailwind reads `_` as a space). */
const contextName = (node: Node) => node.type.name.replaceAll("_", "-");

/** The block before another as `data-after` writes it: its name, and a heading's level after it (`heading-2`). */
const afterName = (node: Node) => (typeof node.attrs.level === "number" ? `${contextName(node)}-${node.attrs.level}` : contextName(node));

function contextOf(doc: Node, pos: number, node: Node, parent: Node, index: number): Record<string, string> {
  const out: Record<string, string> = {};
  const $pos = doc.resolve(pos);
  const names: string[] = [];
  let same = 0;
  for (let d = $pos.depth; d > 0; d--) {
    const around = $pos.node(d);
    names.push(contextName(around));
    if (around.type === node.type) same++;
  }
  if (names.length) out["data-in"] = names.join(" ");
  if (same) out["data-depth"] = String(same);
  if (index === 0) out["data-first"] = "";
  if (index === parent.childCount - 1) out["data-last"] = "";
  if (index > 0) out["data-after"] = afterName(parent.child(index - 1));
  return out;
}

/** An attribute left out: one not given, or an empty class or style. An empty `data-*` is there, as `data-empty=""`. */
const absent = (name: string, value: string | undefined): value is undefined => value === undefined || (value === "" && (name === "class" || name === "style"));

/** `attrs` with `more` added: classes and styles join, and any other attribute keeps the first value. */
export function joinAttributes(attrs: Record<string, string>, more: ViewAttributes | null | undefined): Record<string, string> {
  if (!more) return attrs;
  for (const [name, value] of Object.entries(more)) {
    if (absent(name, value)) continue;
    const before = attrs[name];
    if (before === undefined) attrs[name] = value;
    else if (name === "class") attrs[name] = `${before} ${value}`;
    else if (name === "style") attrs[name] = `${before}; ${value}`;
  }
  return attrs;
}

/** The attributes `list` gives `value`, joined. */
export function resolveAttributes<T>(list: readonly AttributesFor<T>[] | undefined, value: T): Record<string, string> {
  const out: Record<string, string> = {};
  for (const attrs of list ?? []) joinAttributes(out, typeof attrs === "function" ? attrs(value) : attrs);
  return out;
}

/**
 * The attributes the editor's `nodeAttributes` give a node, or a node view's part named by its
 * `data-slot`, for a node view to put on what it draws: `setAttributes(header, attributesOf(state, "code-header", node))`.
 */
export const attributesOf = (state: EditorState, name: string, node: Node): Record<string, string> => resolveAttributes(nodeAttributes.get(state)[name], node);

/**
 * Draw node `name` by its `toDOM`, with the parts in it named by `parts` (their `data-slot`) given what `nodeAttributes` give each, as a node view's parts are:
 * `nodeParts("callout", ["callout-icon", "callout-body"])`. The node's HTML, written by the same
 * `toDOM`, leaves them out. The view draws it with a node view of its own while a part is given
 * attributes, and a framework's binding (`drawnByFramework`) with its component, which draws no
 * element of its own around the node's.
 */
export const nodeParts = (name: string, parts: readonly string[]): Extension => nodePartsFacet.of({ [name]: parts });

/** The parts each node has, by node name, as `nodeParts` named them: for a framework's component that draws them (`attributedNodeSpec`). */
export const nodePartsOf = (state: EditorState): PartsByName => nodePartsFacet.get(state);

/**
 * What a node with parts is drawn as: its `toDOM`, with each element whose `data-slot` is one of
 * `parts` given what `given` (the editor's `nodeAttributes`) give that name. The view's node views
 * draw by it, and so does a framework's component, so a look reaches a part whichever draws it.
 */
export function attributedNodeSpec(node: Node, parts: readonly string[], given: ByName<Node>): DOMOutputSpec {
  const spec = node.type.spec.toDOM?.(node) ?? ["div", 0];
  return parts.some((part) => given[part]) ? withParts(spec, parts, given, node) : spec;
}

function withParts(spec: DOMOutputSpec, parts: readonly string[], given: ByName<Node>, node: Node): DOMOutputSpec {
  if (!isArraySpec(spec)) return spec;
  const [tag, ...rest] = spec;
  const drawn: DOMOutputSpec = [tag, ...rest.map((child) => (isArraySpec(child) ? withParts(child, parts, given, node) : child))];
  const slot = isAttrsObject(rest[0]) ? rest[0]["data-slot"] : undefined;
  return slot && parts.includes(slot) ? addAttrs(drawn, resolveAttributes(given[slot], node)) : drawn;
}

/** The view's node views for the nodes with parts, where a part is given attributes. */
function partViews(byName: PartsByName, given: ByName<Node>): Plugin[] {
  const nodeViews: Record<string, NodeViewConstructor> = {};
  for (const [name, parts] of Object.entries(byName)) {
    if (!parts.some((part) => given[part])) continue;
    nodeViews[name] = (node, view) => {
      const { dom, contentDOM } = DOMSerializer.renderSpec(view.dom.ownerDocument, attributedNodeSpec(node, parts, given));
      let current = node;
      return {
        dom,
        contentDOM: contentDOM ?? null,
        update: (next) => {
          if (!next.sameMarkup(current)) return false;
          current = next;
          return true;
        },
      };
    };
  }
  return Object.keys(nodeViews).length ? [new Plugin({ props: { nodeViews } })] : [];
}

/** Put `attrs` on `dom`, a node view's element: classes and styles join the ones it has. */
export function setAttributes(dom: HTMLElement, attrs: ViewAttributes): void {
  for (const [name, value] of Object.entries(attrs)) {
    if (absent(name, value)) continue;
    if (name === "class") dom.classList.add(...value.split(/\s+/).filter(Boolean));
    else if (name === "style") dom.style.cssText = dom.style.cssText ? `${dom.style.cssText}; ${value}` : value;
    else dom.setAttribute(name, value);
  }
}
