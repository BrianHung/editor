import type { InputRule } from "prosemirror-inputrules";
import type { MarkSpec, NodeSpec } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import type { NodeAttrSpec, NodeAttrTarget } from "./builtins";
import type { Made } from "./resolve";
import { type AnyFacet, type CompartmentRef, type Extension, type ExtensionContext, leaf, makeExtension, type Part, type PluginSource } from "./extension";

/**
 * Options with every one set, as a facet's `combine` gives them back once it fills in the defaults:
 * `Required`, without the `undefined` an option may be passed as.
 */
export type Filled<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };

/** What `combineConfig` gives back: each option set, or else its default. */
export type CombinedConfig<Options, Defaults> = { [K in keyof Options]-?: Exclude<Options[K], undefined> | (K extends keyof Defaults ? Defaults[K] : never) };

/**
 * Options from several inputs as one, for a facet's `combine`, as CodeMirror's `combineConfig`: each
 * from the first input (the highest priority) that sets it, else from `defaults`, which names every
 * option. `combine: (inputs) => combineConfig(inputs, { limit: 20, placeholder: null })`.
 */
export function combineConfig<Options extends object, const Defaults extends { readonly [K in keyof Options]-?: unknown }>(
  inputs: readonly Options[],
  defaults: Defaults,
): CombinedConfig<Options, Defaults> {
  const combined: Record<string, unknown> = { ...defaults };
  const set = new Set<string>();
  for (const input of inputs)
    for (const [key, value] of Object.entries(input))
      if (value !== undefined && key in defaults && !set.has(key)) {
        set.add(key);
        combined[key] = value;
      }
  return combined as CombinedConfig<Options, Defaults>;
}

/** How a facet's inputs become its value. */
export interface FacetConfig<I, O> {
  /** The facet's value from its inputs, highest priority first. Defaults to the array of inputs. */
  combine?: ((inputs: readonly I[]) => O) | undefined;
  /** An extension added, once, to any editor that has an input to this facet. */
  enables?: Extension | undefined;
  /** Shown in errors and dev tools in place of an anonymous facet. */
  name?: string | undefined;
}

declare const types: unique symbol;

/**
 * An extension point, as CodeMirror's facets: inputs from extensions, combined into one value per
 * configuration, read with `facetValue(state, facet)` or, while plugins are made, `ctx.facet(facet)`.
 */
export interface Facet<I, O = readonly I[]> {
  /** An extension that adds `value` to the facet. */
  of(value: I): Extension<never, never>;
  /** Types only: what goes in and what comes out. */
  readonly [types]?: { input: I; output: O };
  /** @internal */
  readonly name: string;
  /** @internal Inputs as one value; `combine([])` is the default. */
  combine(inputs: readonly I[]): O;
  /** @internal The value when nothing adds to the facet. */
  readonly default: O;
  /** @internal What it adds to any editor that has an input to it. */
  readonly enables: Extension | undefined;
}

/** Two lists of the same items, in the same order. */
export const sameItems = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x, i) => x === b[i]);

let count = 0;

// Without `combine`, `O` is its default, the array of inputs, which a type parameter's default can't promise.
const inputsAsOutput = <I, O>(inputs: readonly I[]): O => inputs as unknown as O;

/** A value a facet's `combine` made, as that facet's output: a map that holds many facets' values can't keep each one's type. */
export const outputOf = <I, O>(_facet: Facet<I, O>, value: unknown): O => value as O;

/** A new facet: `const completionSources = defineFacet<CompletionSource>()`. */
export function defineFacet<I, O = readonly I[]>(config: FacetConfig<I, O> = {}): Facet<I, O> {
  const combine = config.combine ?? inputsAsOutput<I, O>;
  let fallback: { value: O } | undefined;
  const facet: Facet<I, O> = {
    name: config.name ?? `facet${++count}`,
    enables: config.enables,
    combine,
    get default() {
      fallback ??= { value: combine([]) };
      return fallback.value;
    },
    of: (value) => {
      const input = leaf({ facet, value });
      return config.enables ? makeExtension({ parts: null, children: [input, config.enables], priority: undefined }) : input;
    },
  };
  return facet;
}

/** One configuration: its facets' values, and what it was resolved from. */
export interface Built {
  /** The plugin that marks a state as made from this configuration. */
  plugin: Plugin;
  values: Map<AnyFacet, unknown>;
  /** What it was resolved from, for `compartment.reconfigure`: the whole tree, what each compartment holds, and the plugins it made. */
  root: Extension;
  contents: ReadonlyMap<CompartmentRef, Extension>;
  /** The contents its owner gave (`resolveExtension`'s `compartments`); the rest of `contents` are swaps carried over. */
  given: ReadonlyMap<CompartmentRef, Extension>;
  plugins: readonly Plugin[];
  /** What this configuration made, which the editor's next configuration reuses. */
  made: Made;
}

/** Whether a part is an input to `facet`, and so holds a value of its input type. */
export const isInput = <I>(part: Part, facet: Facet<I, unknown>): part is Part & { value: I } => part.facet === facet;

/** Facet inputs grouped by facet, in the order given. */
export function byFacet(parts: readonly Part[]): Map<AnyFacet, Part[]> {
  const out = new Map<AnyFacet, Part[]>();
  for (const part of parts) {
    const list = out.get(part.facet);
    if (list) list.push(part);
    else out.set(part.facet, [part]);
  }
  return out;
}

const builtOf = new WeakMap<Plugin, Built>();

/**
 * A configuration, marked by a plugin of its own that every state made from it holds. A new
 * configuration gets a new plugin, so `state.reconfigure` never mistakes it for the old one.
 */
export function configuration(
  values: Map<AnyFacet, unknown>,
  root: Extension,
  contents: ReadonlyMap<CompartmentRef, Extension>,
  given: ReadonlyMap<CompartmentRef, Extension>,
  made: Made,
  swap: (built: Built, tr: Transaction, swapped: Swapped | null) => Swapped | null,
): Built {
  // Its state is what transactions swapped into the configuration's compartments (`compartment.swap`).
  // `state.reconfigure` hands a new configuration's plugin the old one's state, by key: start afresh.
  const plugin = new Plugin<Swapped | null>({
    key: swappedKey,
    state: { init: () => null, apply: (tr, swapped) => swap(built, tr, swapped?.built === built ? swapped : null) },
  });
  const built: Built = { plugin, values, root, contents, given, plugins: [], made };
  builtOf.set(plugin, built);
  return built;
}

/** The configuration of a state, found once per `state.plugins` (which every state of a configuration shares). */
const located = new WeakMap<readonly Plugin[], Built | null>();

export function locate(state: EditorState): Built | null {
  let built = located.get(state.plugins);
  if (built === undefined) {
    built = null;
    for (const plugin of state.plugins) {
      const found = builtOf.get(plugin);
      if (found) {
        built = found;
        break;
      }
    }
    located.set(state.plugins, built);
  }
  return built;
}

/**
 * What transactions have put in a configuration's compartments since it was made
 * (`compartment.swap`), and the facet values that gives. A new configuration starts from these
 * contents, with none of its own.
 */
export interface Swapped {
  built: Built;
  contents: ReadonlyMap<CompartmentRef, Extension>;
  values: Map<AnyFacet, unknown>;
}

export const swappedKey = new PluginKey<Swapped | null>("swapped");

/** The swaps made in a state's configuration, or null when there are none. */
function swappedIn(state: EditorState): Swapped | null {
  const swapped = swappedKey.getState(state);
  return swapped && swapped.built === locate(state) ? swapped : null;
}

const noContents: ReadonlyMap<CompartmentRef, Extension> = new Map();

/** What each compartment of a state's configuration holds where it isn't what the tree gives it, swaps included. */
export const contentsOf = (state: EditorState): ReadonlyMap<CompartmentRef, Extension> => swappedIn(state)?.contents ?? locate(state)?.contents ?? noContents;

/** A facet's value in a state: CodeMirror's `state.facet(f)`. */
export function facetValue<I, O>(state: EditorState, facet: Facet<I, O>): O {
  const values = (swappedIn(state) ?? locate(state))?.values;
  return values?.has(facet) ? outputOf(facet, values.get(facet)) : facet.default;
}

/** The component types a UI framework's package declares, by declaration merging, for `NodeComponent` and `MarkComponent`. */
// biome-ignore lint/suspicious/noEmptyInterface: a framework's package fills it in, by declaration merging.
export interface ComponentTypes {}
/** What draws a node, as the framework declares it in `ComponentTypes`. */
export type NodeComponent = ComponentTypes extends { node: infer C } ? C : unknown;
/** What draws a mark, as the framework declares it in `ComponentTypes`. */
export type MarkComponent = ComponentTypes extends { mark: infer C } ? C : unknown;

/** The built-in facets, whose inputs make the schema, the plugins and the node views. */
export const facets = {
  /** Node types by name. The first (highest) of a name is the one in the schema; `doc` is the top node. */
  nodes: defineFacet<{ name: string; spec: NodeSpec }>({ name: "nodes" }),
  /** Mark types by name. The first (highest) of a name wins. */
  marks: defineFacet<{ name: string; spec: MarkSpec }>({ name: "marks" }),
  /** Attributes added to node types defined elsewhere. */
  nodeAttrs: defineFacet<{ type: NodeAttrTarget; attr: string; spec: NodeAttrSpec }>({ name: "nodeAttrs" }),
  /** Marks, by name, that every node holding blocks allows on them as node marks. */
  blockMarks: defineFacet<readonly string[], readonly string[]>({ combine: (lists) => [...new Set(lists.flat())], name: "blockMarks" }),
  /** Filters that replace or drop a dispatched transaction before it applies, in priority order. */
  dispatchFilters: defineFacet<(tr: Transaction, state: EditorState) => Transaction | null>({ name: "dispatchFilters" }),
  /** ProseMirror plugins, highest priority first. */
  plugins: defineFacet<PluginSource>({ name: "plugins" }),
  /** Keymaps, highest priority first. A key bound to `null` is left out of every lower one. */
  keymaps: defineFacet<Readonly<Record<string, Command | null>> | ((ctx: ExtensionContext) => Readonly<Record<string, Command | null>>)>({ name: "keymaps" }),
  /** Input rules, gathered into the editor's one input-rules plugin. */
  inputRules: defineFacet<InputRule | readonly InputRule[] | ((ctx: ExtensionContext) => InputRule | readonly InputRule[])>({ name: "inputRules" }),
  /**
   * Node views by node name. A node has one view: the first (highest) of its views and its
   * components (`nodeComponents`), so a component draws a node only above every view of it.
   */
  nodeViews: defineFacet<{ name: string; view: NodeViewConstructor }>({ name: "nodeViews" }),
  /** A UI framework's components that draw nodes, by node name. Ranked with `nodeViews`. */
  nodeComponents: defineFacet<{ name: string; component: NodeComponent }>({ name: "nodeComponents" }),
  /** A UI framework's components that draw marks, by mark name. */
  markComponents: defineFacet<{ name: string; component: MarkComponent }>({ name: "markComponents" }),
};
