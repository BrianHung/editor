import type { EditorState, Plugin } from "prosemirror-state";
import type { Schema } from "prosemirror-model";

/**
 * Where an extension's plugins, keys and rules run relative to others: higher runs first, and a
 * higher node comes first in the schema (so the default block is the highest one in its group).
 * Inside one priority, extensions run in the order they were given.
 */
export const Priority = { lowest: 0, low: 1, default: 2, high: 3, highest: 4 } as const;
/** One of `Priority`'s levels. */
export type Priority = (typeof Priority)[keyof typeof Priority];

/**
 * What a plugin or rule is made with: the schema the editor ended up with, and `facet(f)`, a facet's
 * value from the inputs added with `of` (a derived input has no value until there is a state).
 */
export interface ExtensionContext {
  schema: Schema;
  facet<I, O>(facet: FacetOf<I, O>): O;
}

/**
 * One piece of an extension: an input to a facet. Everything an editor is made of is one, the nodes,
 * marks, plugins and keys (inputs to the built-in facets) as much as your own.
 */
export type Part = { facet: AnyFacet; value: unknown; get?: (state: EditorState) => unknown };

/** A facet with its types erased, as the extension tree holds it. */
export interface AnyFacet {
  readonly name: string;
  readonly enables: Extension | undefined;
  /** Only `of` inputs: it is known when plugins are made, and the same in every state. */
  readonly static: boolean;
  combine(inputs: readonly unknown[]): unknown;
  compare(a: unknown, b: unknown): boolean;
  /** `combine([])`, the value when nothing adds to it. */
  readonly default: unknown;
}

/** The typed face of a facet, enough to read it. `Facet` in `./facet` is the whole of it. */
export interface FacetOf<I, O> {
  readonly name: string;
  combine(inputs: readonly I[]): O;
}

/** A part of the configuration that can be swapped while the editor runs. `Compartment` in `./compartment`. */
export interface CompartmentRef {
  readonly name: string;
}

declare const names: unique symbol;

/**
 * A piece of an editor: nodes, marks, keys, rules, plugins or facet inputs, or a union of those.
 * Build one with the `define*` functions and `facet.of`, and combine them with `union`. It is an
 * opaque value, as CodeMirror's is: what it holds is read only by `resolve`.
 *
 * Its type carries the names of the nodes and marks it defines, so `resolve(extension).schema` is a
 * `Schema<"doc" | "paragraph" | …, "strong" | …>`. Nothing at runtime reads them.
 */
export interface Extension<Nodes extends string = string, Marks extends string = string> {
  /** Types only: the names of the nodes and marks it defines. */
  readonly [names]?: { nodes: Nodes; marks: Marks };
}

/** What an extension holds, kept out of its public type. */
export interface ExtensionNode {
  readonly parts: readonly Part[] | null;
  readonly children: readonly Extension[] | null;
  readonly priority: Priority | undefined;
  /** Set on `compartment.of(…)`: its children are what the compartment holds now. */
  readonly compartment?: CompartmentRef;
}

const contents = new WeakMap<Extension, ExtensionNode>();

/** An extension holding `node`. */
export function makeExtension<Nodes extends string = never, Marks extends string = never>(node: ExtensionNode): Extension<Nodes, Marks> {
  const extension: Extension<Nodes, Marks> = Object.freeze({});
  contents.set(extension, node);
  return extension;
}

/** What an extension holds. */
export function nodeOf(extension: Extension): ExtensionNode {
  const node = contents.get(extension);
  if (!node) throw new TypeError("Not an extension: make one with a define* function, facet.of() or union().");
  return node;
}

/** The node names an extension defines: `NodesOf<typeof page>`. */
export type NodesOf<E> = E extends { readonly [names]?: { nodes: infer N extends string } } ? N : never;
/** The mark names an extension defines. */
export type MarksOf<E> = E extends { readonly [names]?: { marks: infer M extends string } } ? M : never;

/** An extension of one part. */
export const leaf = (part: Part): Extension<never, never> => makeExtension({ parts: [part], children: null, priority: undefined });

/** Several extensions as one. Their order is kept inside each priority. */
export function union<const E extends readonly Extension[]>(...extensions: E): Extension<NodesOf<E[number]>, MarksOf<E[number]>> {
  return makeExtension({ parts: null, children: extensions, priority: undefined });
}

/** The same extension at another priority (and everything in it that sets none of its own). */
export function withPriority<E extends Extension>(extension: E, priority: Priority): Extension<NodesOf<E>, MarksOf<E>> {
  return makeExtension({ ...nodeOf(extension), priority });
}

/** What a plugin source is: a plugin, several, or a function that makes them once the schema is known. */
export type PluginSource = Plugin | readonly Plugin[] | ((ctx: ExtensionContext) => Plugin | readonly Plugin[]);
