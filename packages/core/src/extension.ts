import type { EditorState, Plugin } from "prosemirror-state";
import type { Schema } from "prosemirror-model";
import type { Facet } from "./facet";

/** Extension priorities: a higher one's plugins, keys and nodes come first. */
export const Priority = { lowest: 0, low: 1, default: 2, high: 3, highest: 4 } as const;
/** One of `Priority`'s levels. */
export type Priority = (typeof Priority)[keyof typeof Priority];

/** What a plugin or rule is made with: the editor's schema and its static facets' values. */
export interface ExtensionContext {
  schema: Schema;
  facet<I, O>(facet: Facet<I, O>): O;
}

/** An input to a facet, the unit an extension is made of. */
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

/** A part of the configuration that can be swapped while the editor runs. `Compartment` in `./compartment`. */
export interface CompartmentRef {
  readonly name: string;
}

declare const names: unique symbol;

/**
 * An opaque piece of an editor's configuration, as CodeMirror's: facet inputs, or a union of
 * extensions. Its type carries the names of the nodes and marks it defines.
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

/** `extension` at another priority, for the parts in it that set none of their own. */
export function withPriority<E extends Extension>(extension: E, priority: Priority): Extension<NodesOf<E>, MarksOf<E>> {
  return makeExtension({ ...nodeOf(extension), priority });
}

/** Plugins, or a function making them from the editor's context. */
export type PluginSource = Plugin | readonly Plugin[] | ((ctx: ExtensionContext) => Plugin | readonly Plugin[]);
