import type { InputRule } from "prosemirror-inputrules";
import type { AttributeSpec, MarkSpec, NodeSpec, NodeType, Schema } from "prosemirror-model";
import type { Command, EditorState, Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";

/**
 * Where an extension's plugins, keys and rules run relative to others: higher runs first, and a
 * higher node comes first in the schema (so the default block is the highest one in its group).
 * Inside one priority, extensions run in the order they were given.
 */
export const Priority = { lowest: 0, low: 1, default: 2, high: 3, highest: 4 } as const;
/** One of `Priority`'s levels. */
export type Priority = (typeof Priority)[keyof typeof Priority];

/** The context a plugin or rule is made in: the schema the editor ended up with. */
export interface ExtensionContext {
  schema: Schema;
}

/**
 * One piece of an extension: a node, mark, attribute, plugin, keymap, input rule, node view,
 * component, or an input to a facet (`facet.of`, `facet.derive`).
 */
export type Part =
  | { kind: "node"; name: string; spec: NodeSpec }
  | { kind: "mark"; name: string; spec: MarkSpec }
  | { kind: "nodeAttr"; type: NodeAttrTarget; attr: string; spec: NodeAttrSpec }
  | { kind: "plugin"; make: (ctx: ExtensionContext) => Plugin | Plugin[] }
  | { kind: "keymap"; keys: Record<string, Command> }
  | { kind: "inputRule"; make: (ctx: ExtensionContext) => InputRule | InputRule[] }
  | { kind: "nodeView"; name: string; view: NodeViewConstructor }
  | { kind: "component"; target: "node" | "mark"; name: string; component: unknown }
  | FacetInput;

/** An input to a facet: a value (`facet.of`), or one read from each state (`facet.derive`). */
export type FacetInput = { kind: "facet"; facet: AnyFacet; value: unknown; get?: (state: EditorState) => unknown };

/** A facet with its types erased, as the extension tree holds it. */
export interface AnyFacet {
  readonly name: string;
  readonly enables: Extension | undefined;
  combine(inputs: readonly unknown[]): unknown;
  compare(a: unknown, b: unknown): boolean;
  /** `combine([])`, the value when nothing adds to it. */
  readonly default: unknown;
}

/**
 * A piece of an editor: a node, a mark, keys, rules or plugins, or a union of those.
 * Build one with the `define*` functions and combine them with `union`.
 */
export interface Extension {
  readonly parts: readonly Part[] | null;
  readonly children: readonly Extension[] | null;
  readonly priority: Priority | undefined;
}

/** An extension of one part. */
export const leaf = (part: Part): Extension => ({ parts: [part], children: null, priority: undefined });

/** Anything that lists specs by name: a plain record, or ProseMirror's OrderedMap (`schema.spec.nodes`). */
export type SpecMap<S> = Record<string, S> | { forEach(fn: (name: string, spec: S) => void): void };

const entriesOf = <S>(map: SpecMap<S>): [string, S][] => {
  if (typeof map.forEach !== "function") return Object.entries(map as Record<string, S>);
  const out: [string, S][] = [];
  (map as { forEach(fn: (name: string, spec: S) => void): void }).forEach((name, spec) => {
    out.push([name, spec]);
  });
  return out;
};

/**
 * Node types, as ProseMirror's own spec map: `defineNodes({ heading: { content: "inline*", … } })`.
 * Anything that already is one drops in too: prosemirror-schema-basic's `nodes`, prosemirror-tables'
 * `tableNodes()`, or another editor's `schema.spec.nodes`. Their order is kept. As in ProseMirror,
 * the node named `doc` is the top node.
 */
export function defineNodes(specs: SpecMap<NodeSpec>): Extension {
  return { parts: entriesOf(specs).map(([name, spec]): Part => ({ kind: "node", name, spec })), children: null, priority: undefined };
}

/** Mark types, as ProseMirror's own spec map: `defineMarks({ strong: { … } })`, or `schema.spec.marks`. */
export function defineMarks(specs: SpecMap<MarkSpec>): Extension {
  return { parts: entriesOf(specs).map(([name, spec]): Part => ({ kind: "mark", name, spec })), children: null, priority: undefined };
}

/** An attribute another extension adds to a node type, with how it reads from and writes to the DOM. */
export interface NodeAttrSpec extends AttributeSpec {
  /** The DOM attribute it is written as, or a function returning attributes to merge. Unset: not rendered. */
  toDOM?: string | ((value: unknown) => Record<string, string> | null | undefined);
  /** Read it back from a parsed element. Defaults to the `toDOM` attribute when that is a string. */
  parseDOM?: (dom: HTMLElement) => unknown;
}

/**
 * The node types an attribute goes on: a name (`"paragraph"`), `"*"` for every node in the `block`
 * group, or a test of each node type in the finished schema (`(type) => type.isTextblock`).
 */
export type NodeAttrTarget = string | ((type: NodeType) => boolean);

/** Add an attribute to existing node types. */
export function defineNodeAttr(spec: NodeAttrSpec & { type: NodeAttrTarget; attr: string }): Extension {
  const { type, attr, ...rest } = spec;
  return leaf({ kind: "nodeAttr", type, attr, spec: rest });
}

/** A ProseMirror plugin, or a function that makes plugins once the schema is known. */
export function definePlugin(plugin: Plugin | Plugin[] | ((ctx: ExtensionContext) => Plugin | Plugin[])): Extension {
  return leaf({ kind: "plugin", make: typeof plugin === "function" ? plugin : () => plugin });
}

/** Keys: `{ "Mod-b": toggleMark("bold") }`. A key handled by a higher extension never reaches a lower one. */
export function defineKeymap(keys: Record<string, Command>): Extension {
  return leaf({ kind: "keymap", keys });
}

/** Input rules, gathered into the editor's one input-rules plugin (so `undoInputRule` takes any of them back). */
export function defineInputRule(make: InputRule | InputRule[] | ((ctx: ExtensionContext) => InputRule | InputRule[])): Extension {
  return leaf({ kind: "inputRule", make: typeof make === "function" ? make : () => make });
}

/** A node view for a node type. */
export function defineNodeView(name: string, view: NodeViewConstructor): Extension {
  return leaf({ kind: "nodeView", name, view });
}

/**
 * A UI framework's component that draws a node or mark, such as a React node view. The core never
 * calls it: `resolve` hands it back in `components`, for the framework's editor to render.
 * `@editor-components/react`'s `defineNodeComponent` and `defineMarkComponent` type it for React.
 */
export function defineComponent(target: "node" | "mark", name: string, component: unknown): Extension {
  return leaf({ kind: "component", target, name, component });
}

/** Several extensions as one. Their order is kept inside each priority. */
export function union(...extensions: readonly Extension[]): Extension {
  return { parts: null, children: extensions, priority: undefined };
}

/** The same extension at another priority (and everything in it that sets none of its own). */
export function withPriority(extension: Extension, priority: Priority): Extension {
  return { ...extension, priority };
}

/**
 * `withPriority` by level, as CodeMirror's `Prec`: `prec.high(extension)`.
 */
export const prec = {
  highest: (extension: Extension) => withPriority(extension, Priority.highest),
  high: (extension: Extension) => withPriority(extension, Priority.high),
  default: (extension: Extension) => withPriority(extension, Priority.default),
  low: (extension: Extension) => withPriority(extension, Priority.low),
  lowest: (extension: Extension) => withPriority(extension, Priority.lowest),
} as const;
