import type { InputRule } from "prosemirror-inputrules";
import type { AttributeSpec, MarkSpec, NodeSpec, Schema } from "prosemirror-model";
import type { Command, Plugin } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";

/**
 * Where an extension's plugins, keys and rules run relative to others: higher runs first, and a
 * higher node comes first in the schema (so the default block is the highest one in its group).
 * Inside one priority, extensions run in the order they were given.
 */
export const Priority = { lowest: 0, low: 1, default: 2, high: 3, highest: 4 } as const;
export type Priority = (typeof Priority)[keyof typeof Priority];

/** A command that takes arguments: `toggleMark("bold")` returns the Command that does it. */
// biome-ignore lint/suspicious/noExplicitAny: command arguments are any shape; their types come from the extension.
export type CommandCreator<Args extends any[] = any[]> = (...args: Args) => Command;

/** What an extension adds, at the type level: the node and mark names it defines and its commands. */
export interface ExtensionTyping {
  nodes?: string;
  marks?: string;
  // biome-ignore lint/suspicious/noExplicitAny: see CommandCreator.
  commands?: Record<string, any[]>;
}

/** The context a plugin or rule is made in: the schema the editor ended up with. */
export interface ExtensionContext {
  schema: Schema;
}

export type Facet =
  | { kind: "node"; name: string; spec: NodeSpec; topNode: boolean }
  | { kind: "mark"; name: string; spec: MarkSpec }
  | { kind: "nodeAttr"; type: string; attr: string; spec: NodeAttrSpec }
  | { kind: "plugin"; make: (ctx: ExtensionContext) => Plugin | Plugin[] }
  | { kind: "keymap"; keys: Record<string, Command> }
  | { kind: "inputRule"; make: (ctx: ExtensionContext) => InputRule | InputRule[] }
  | { kind: "commands"; commands: Record<string, CommandCreator> }
  | { kind: "nodeView"; name: string; view: NodeViewConstructor };

/**
 * A piece of an editor: a node, a mark, keys, rules, plugins or commands, or a union of those.
 * Build one with the `define*` functions and combine them with `union`.
 */
export interface Extension<T extends ExtensionTyping = ExtensionTyping> {
  readonly facets: readonly Facet[] | null;
  readonly children: readonly Extension[] | null;
  readonly priority: Priority | undefined;
  /** Types only: what this extension adds. Never set at runtime. */
  readonly _typing?: T;
}

const leaf = <T extends ExtensionTyping>(facet: Facet): Extension<T> => ({ facets: [facet], children: null, priority: undefined });

/** A node type. Set `topNode` on the document's root (`doc`). */
export function defineNodeSpec<const Name extends string>(spec: NodeSpec & { name: Name; topNode?: boolean }): Extension<{ nodes: Name }> {
  const { name, topNode = false, ...rest } = spec;
  return leaf({ kind: "node", name, spec: rest, topNode });
}

/** Anything that lists specs by name: a plain record, or ProseMirror's OrderedMap (`schema.spec.nodes`). */
export type SpecMap<S> = Record<string, S> | { forEach(fn: (name: string, spec: S) => void): void };

const entriesOf = <S>(map: SpecMap<S>): [string, S][] => {
  const out: [string, S][] = [];
  if (typeof (map as { forEach?: unknown }).forEach === "function" && !Array.isArray(map))
    (map as { forEach(fn: (n: string, s: S) => void): void }).forEach((n, s) => {
      out.push([n, s]);
    });
  else out.push(...Object.entries(map as Record<string, S>));
  return out;
};

/**
 * Nodes from anywhere, as they are: `prosemirror-schema-basic`'s `nodes`, `tableNodes()` from
 * prosemirror-tables, or another editor's `schema.spec.nodes`. Their order is kept, and `doc` is
 * the top node when there is one.
 */
export function defineNodes(specs: SpecMap<NodeSpec>): Extension {
  return { facets: entriesOf(specs).map(([name, spec]): Facet => ({ kind: "node", name, spec, topNode: false })), children: null, priority: undefined };
}

/** Marks from anywhere, as they are: `prosemirror-schema-basic`'s `marks`, or `schema.spec.marks`. */
export function defineMarks(specs: SpecMap<MarkSpec>): Extension {
  return { facets: entriesOf(specs).map(([name, spec]): Facet => ({ kind: "mark", name, spec })), children: null, priority: undefined };
}

/** A mark type. */
export function defineMarkSpec<const Name extends string>(spec: MarkSpec & { name: Name }): Extension<{ marks: Name }> {
  const { name, ...rest } = spec;
  return leaf({ kind: "mark", name, spec: rest });
}

/** An attribute another extension adds to a node type, with how it reads from and writes to the DOM. */
export interface NodeAttrSpec extends AttributeSpec {
  /** The DOM attribute it is written as, or a function returning attributes to merge. Unset: not rendered. */
  toDOM?: string | ((value: unknown) => Record<string, string> | null | undefined);
  /** Read it back from a parsed element. Defaults to the `toDOM` attribute when that is a string. */
  parseDOM?: (dom: HTMLElement) => unknown;
}

/** Add an attribute to an existing node type (`"paragraph"`, or `"*"` for every block). */
export function defineNodeAttr(spec: NodeAttrSpec & { type: string; attr: string }): Extension {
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

/** Commands, typed by their arguments: `editor.commands.toggleBold()`, `editor.can.toggleBold()`. */
export function defineCommands<C extends Record<string, CommandCreator>>(commands: C): Extension<{ commands: { [K in keyof C]: Parameters<C[K]> } }> {
  return leaf({ kind: "commands", commands });
}

/** A node view for a node type. */
export function defineNodeView(name: string, view: NodeViewConstructor): Extension {
  return leaf({ kind: "nodeView", name, view });
}

// Each helper distributes over the union of the extensions given.
type NodesOf<X> = X extends Extension<infer T> ? (T extends { nodes: infer N extends string } ? N : never) : never;
type MarksOf<X> = X extends Extension<infer T> ? (T extends { marks: infer M extends string } ? M : never) : never;
// biome-ignore lint/suspicious/noExplicitAny: see CommandCreator.
type CommandsIn<X> = X extends Extension<infer T> ? (T extends { commands: infer C extends Record<string, any[]> } ? C : never) : never;
type UnionTyping<E extends readonly Extension[]> = {
  nodes: NodesOf<E[number]>;
  marks: MarksOf<E[number]>;
  commands: CommandsOf<UnionToIntersection<CommandsIn<E[number]>>>;
};
// With no commands the intersection is `unknown`: no commands, then.
// biome-ignore lint/suspicious/noExplicitAny: see CommandCreator.
type CommandsOf<I> = I extends Record<string, any[]> ? I : Record<never, never>;
// biome-ignore lint/suspicious/noExplicitAny: the standard union-to-intersection helper.
type UnionToIntersection<U> = (U extends any ? (x: U) => void : never) extends (x: infer I) => void ? I : never;

/** Several extensions as one. Their order is kept inside each priority. */
export function union<const E extends readonly Extension[]>(...extensions: E): Extension<UnionTyping<E>> {
  return { facets: null, children: extensions, priority: undefined };
}

/** The same extension at another priority (and everything in it that sets none of its own). */
export function withPriority<T extends ExtensionTyping>(extension: Extension<T>, priority: Priority): Extension<T> {
  return { ...extension, priority };
}

/** The typing of an extension: its node and mark names and its commands. */
export type TypingOf<E> = E extends Extension<infer T> ? T : never;
