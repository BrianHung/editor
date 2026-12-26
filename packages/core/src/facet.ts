import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { Schema } from "prosemirror-model";
import { editorError } from "./diagnostic";
import type { ConfigurationOutput } from "./config";
import type { Compartment } from "./extension";

// The configuration system, as CodeMirror's: extensions are trees of facet inputs, resolved into one
// value per facet, with compartments that can be swapped while the editor runs.

// Extensions are ordered by precedence, then by their place in the tree: a higher one's plugins,
// keys and nodes come first.
/** A precedence, `Prec.lowest` (0) to `Prec.highest` (4). */
type Level = 0 | 1 | 2 | 3 | 4;

/** What a plugin, a keymap or an input rule made for each editor is made with: the editor's schema. */
export interface ExtensionContext {
  schema: Schema;
}

/**
 * A piece of an editor's configuration: what `facet.of()`, a feature or a compartment makes, which
 * is opaque, or an array of extensions, nested as deep as you like:
 * `[basicSetup(), table(), keymap.of(keys)]`. An array keeps its order inside each precedence.
 */
export type Extension = { readonly extension?: never } | readonly Extension[];

/** An input to a facet, the unit an extension is made of. */
export interface Part {
  readonly facet: Facet<unknown, unknown>;
  /** The input, or for a computed one the function that computes it. */
  readonly value: unknown;
  /** How a computed input is made (`facet.compute`): from the values of `deps`. */
  readonly computed?: Computed | undefined;
  /** How an input that follows a plugin's state is read (`facet.from`): `get` of the state `key` holds. */
  readonly field?: Field | undefined;
}

/** An input read from plugins' states in each editor state: `sources`, what the plugins hold there, and the input made of them. */
export interface Field {
  readonly sources: (state: EditorState) => readonly unknown[];
  readonly input: (state: EditorState) => unknown;
}

/** How a computed input is made: `get`, from the values of the facets in `deps`. */
export interface Computed {
  readonly deps: readonly Facet.Dependency[];
  readonly get: (ctx: Facet.ComputeContext) => unknown;
  /** Whether `get` makes a list of inputs (`facet.computeN`) rather than one. */
  readonly many?: boolean | undefined;
}

/** An extension's contents, kept in a WeakMap so its type stays opaque. */
export interface ExtensionTree {
  readonly parts: readonly Part[] | null;
  readonly children: readonly Extension[] | null;
  readonly level: Level | undefined;
  /** Set on `compartment.of(…)`: its children are what the compartment holds now. */
  readonly compartment?: Compartment | undefined;
}

const contents = new WeakMap<Extension, ExtensionTree | (() => Extension)>();

/** An opaque extension holding `tree`. Core's own plumbing: no entry point exports it. */
export function makeExtension(tree: ExtensionTree): Extension {
  const extension: Extension = Object.freeze({});
  contents.set(extension, tree);
  return extension;
}

/** The tree `extension` holds; throws for anything else. Core's own plumbing, like `makeExtension`. */
export function treeOf(extension: Extension): ExtensionTree {
  if (Array.isArray(extension)) return { parts: null, children: extension, level: undefined };
  let tree = contents.get(extension);
  if (typeof tree === "function") contents.set(extension, (tree = treeOf(tree())));
  if (!tree) throw editorError("core/not-an-extension", "Not an extension: make one with facet.of(), or list extensions in an array.", { kind: TypeError });
  return tree;
}

/** Make `object` an extension that is what `make` gives, made the first time it is read. Core's own plumbing. */
export function asExtension(object: Extension, make: () => Extension): void {
  contents.set(object, make);
}

const at =
  (level: Level) =>
  (extension: Extension): Extension =>
    makeExtension({ ...treeOf(extension), level });

/**
 * Precedence: `Prec.high(extension)` puts the parts in it that set none of
 * their own ahead of every extension at the default precedence, wherever it is in the tree.
 */
export const Prec = {
  /** Ahead of everything else. */
  highest: at(4),
  /** Ahead of the default. */
  high: at(3),
  /** Where an extension is without `Prec`. */
  default: at(2),
  /** After the default. */
  low: at(1),
  /** After everything else. */
  lowest: at(0),
};

/** An extension point: inputs from extensions, combined into one value read with `facet.get(state)`. */
export class Facet<I, O = readonly I[]> {
  /**
   * The type of the facet's value, never set: its declaration keeps `O` in the published types, so a
   * type that extends a facet still gives `get` its value's type.
   */
  declare readonly valueType?: O;
  private fallback: { value: O } | undefined;
  private enabled: Extension | undefined;

  private constructor(
    /** @internal */
    readonly name: string,
    private readonly config: Facet.Spec<I, O>,
  ) {}

  /** @internal The facet's value from its inputs. */
  combine(inputs: readonly I[]): O {
    return this.config.combine ? this.config.combine(inputs) : inputsAsOutput<I, O>(inputs);
  }

  /** @internal Whether two of the facet's values are the same: `Facet.Spec.compare`, else `===`. */
  compare(a: O, b: O): boolean {
    return this.config.compare ? this.config.compare(a, b) : a === b;
  }

  /** @internal The value when nothing adds to the facet. */
  get default(): O {
    this.fallback ??= { value: this.combine([]) };
    return this.fallback.value;
  }

  /**
   * Options from several inputs as one, for a facet's `combine`: each
   * from the input that sets it, else from `defaults`.
   */
  static combineConfig = combineConfig;

  /** Define a new facet: `const completionSource = Facet.define<CompletionSource>({ name: "completionSource" })`. */
  static define<I, O = readonly I[]>(spec: Facet.Spec<I, O>): Facet<I, O> {
    return new Facet(spec.name, spec);
  }

  /** The facet's value in `state`. */
  get(state: EditorState): O {
    return facetValue(state, this);
  }

  /** An extension that adds `value` to the facet. */
  of(value: I): Extension {
    return this.input({ facet: this, value });
  }

  /**
   * An extension that adds an input computed from the values of the facets in `deps`:
   * `get` reads them with `ctx.facet`. It is computed when the
   * configuration is resolved, and again when a compartment changes the inputs of one of `deps`.
   * A plugin's key among `deps` (`ctx.plugin(key)`) makes it follow that plugin's state, as `from`
   * does: computed again in a state where what the plugin holds has changed.
   */
  compute(deps: readonly Facet.Dependency[], get: (ctx: Facet.ComputeContext) => I): Extension {
    if (this.config.static) throw editorError("core/static-facet", `${this.name} is static: its inputs can't be computed.`);
    return this.input({ facet: this, value: get, computed: { deps, get } });
  }

  /**
   * An extension that adds any number of inputs computed from the values of the facets in `deps`,
   * as `compute` adds one: a feature that offers one block type for each heading level another
   * feature was given, `blockType.computeN([heading.maxLevel], (ctx) => …)`. Not for the facets the
   * configuration makes itself (plugins, keymaps, rules), whose computed input may already be a list.
   */
  computeN(deps: readonly Facet.Dependency[], get: (ctx: Facet.ComputeContext) => readonly I[]): Extension {
    if (this.config.static) throw editorError("core/static-facet", `${this.name} is static: its inputs can't be computed.`);
    return this.input({ facet: this, value: get, computed: { deps, get, many: true } });
  }

  /**
   * An extension that adds an input read from a plugin's state:
   * `get` of what `key` holds (undefined in a state without the plugin), so the facet's value follows
   * it from state to state, the same value while the plugin's state is. A computed input
   * (`compute`) that reads such a facet follows it too; the facets an editor is built from (plugins,
   * keys, rules) can't take one.
   */
  from<T>(key: PluginKey<T>, get: (value: T | undefined) => I): Extension {
    if (this.config.static) throw editorError("core/static-facet", `${this.name} is static: its inputs can't follow a plugin's state.`);
    return this.input({ facet: this, value: get, field: { sources: (state) => [key.getState(state)], input: (state) => get(key.getState(state)) } });
  }

  private input(part: Part): Extension {
    const input = makeExtension({ parts: [part], children: null, level: undefined });
    const { enables } = this.config;
    if (!enables) return input;
    this.enabled ??= typeof enables === "function" ? enables(this) : enables;
    return makeExtension({ parts: null, children: [input, this.enabled], level: undefined });
  }

  toString(): string {
    return `Facet:${this.name}`;
  }
}

export declare namespace Facet {
  /** Options for `Facet.define`. */
  interface Spec<I, O> {
    /** The facet's value from its inputs, highest precedence first. Defaults to the array of inputs. */
    combine?(inputs: readonly I[]): O;
    /**
     * Whether two values are the same, so a value combined again (a compartment reconfigured, a
     * plugin's state that `from` reads changed) keeps the one before it, and what reads the facet
     * sees no change. Defaults to `===`.
     */
    compare?(a: O, b: O): boolean;
    /**
     * An extension added, once, to any editor that has an input to this facet. A function is given the
     * facet, for an extension computed from it: `enables: (self) => plugin.compute([self], …)`.
     */
    enables?: Extension | ((self: Facet<I, O>) => Extension) | undefined;
    /** The facet's name, for errors and debugging: what its inputs are, singular for one-at-a-time inputs (`completionSource`). */
    name: string;
    /** Whether its inputs are all given as they are, never computed (`compute`): a facet the schema is made from. */
    static?: boolean | undefined;
  }
  /**
   * What a computed input (`facet.compute`) is made with: the schema, the values of the facets it
   * depends on, and the states of the plugins it depends on.
   */
  interface ComputeContext extends ExtensionContext {
    facet<I, O>(facet: Facet<I, O>): O;
    /** What the plugin of `key` holds, undefined in a state without it. */
    plugin<T>(key: PluginKey<T>): T | undefined;
  }
  /** What a computed input depends on: facets, and plugins by their key. */
  type Dependency = Facet<never, unknown> | PluginKey;
}

// Without `combine`, `O` is the array of inputs, which a type parameter's default can't promise.
const inputsAsOutput = <I, O>(inputs: readonly I[]): O => inputs as unknown as O;

/** A value `facet`'s `combine` made, as its output type. */
export const outputOf = <I, O>(_facet: Facet<I, O>, value: unknown): O => value as O;

/** Whether a part is an input to `facet`. */
export const isInput = <I>(part: Part, facet: Facet<I, unknown>): part is Part & { value: I } => part.facet === facet;

/**
 * Options from several inputs as one, for a facet's `combine`, as `Config`, the type the facet
 * gives (inferred from it, or given): each option from the input that sets it, else from `defaults`.
 * Two inputs setting one option differently is a conflict, which throws a `RangeError` naming the
 * option, unless `combine` says how to merge that option's values.
 */
export function combineConfig<Config extends object>(
  inputs: readonly NoInfer<{ readonly [K in keyof Config]?: Config[K] | undefined }>[],
  defaults: NoInfer<{ readonly [K in keyof Config]?: Config[K] }>,
  combine: NoInfer<{ readonly [K in keyof Config]?: (first: Config[K], second: Config[K]) => Config[K] }> = {},
): Config {
  const combined: Record<string, unknown> = {};
  // Each merge function takes its own option's values, which `combined[key]` holds.
  const merge = combine as Record<string, ((a: unknown, b: unknown) => unknown) | undefined>;
  for (const input of inputs)
    for (const [key, value] of Object.entries(input)) {
      const current = combined[key];
      if (current === undefined) combined[key] = value;
      else if (current === value || value === undefined) continue;
      else {
        // An own property only: an option named like `Object.prototype`'s members has no merge of its own.
        const join = Object.hasOwn(merge, key) ? merge[key] : undefined;
        if (!join) throw editorError("core/config-conflict", `Config merge conflict for field "${key}".`, { kind: RangeError });
        combined[key] = join(current, value);
      }
    }
  for (const [key, value] of Object.entries(defaults)) if (combined[key] === undefined) combined[key] = value;
  return combined as Config;
}

/** Two lists of the same items, in the same order. */
export const sameItems = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Facet inputs grouped by facet, in the order given. */
export function byFacet(parts: readonly Part[]): Map<Facet<unknown, unknown>, Part[]> {
  const out = new Map<Facet<unknown, unknown>, Part[]>();
  for (const part of parts) {
    const list = out.get(part.facet);
    if (list) list.push(part);
    else out.set(part.facet, [part]);
  }
  return out;
}

/** One configuration: its facets' values, and what it was resolved from. */
export interface Built {
  /** The plugin that marks a state as made from this configuration. */
  plugin: Plugin;
  values: Map<Facet<unknown, unknown>, unknown>;
  root: Extension;
  /** What each compartment holds, swaps carried over included. */
  contents: ReadonlyMap<Compartment, Extension>;
  /** The contents its owner gave (`resolveExtension`'s `compartments`). */
  given: ReadonlyMap<Compartment, Extension>;
  plugins: readonly Plugin[];
  /** What this configuration made, which the editor's next configuration reuses. */
  made: ConfigurationOutput;
}

/** What transactions swapped into a configuration's compartments, and the facet values that gives. */
export interface Swapped {
  built: Built;
  contents: ReadonlyMap<Compartment, Extension>;
  values: Map<Facet<unknown, unknown>, unknown>;
  /** Whether the contents change more than facet values, which waits for `settle`. */
  unsettled: boolean;
}

const swappedKey = new PluginKey<Swapped | null>("swapped");
const builtOf = new WeakMap<Plugin, Built>();

/**
 * A configuration, marked by a plugin of its own that every state made from it holds. A
 * new configuration gets a new plugin, so `state.reconfigure` never mistakes it for the old one.
 */
export function configuration(
  values: Map<Facet<unknown, unknown>, unknown>,
  root: Extension,
  contents: ReadonlyMap<Compartment, Extension>,
  given: ReadonlyMap<Compartment, Extension>,
  made: ConfigurationOutput,
  swap: (built: Built, tr: Transaction, swapped: Swapped | null) => Swapped | null,
): Built {
  // `state.reconfigure` hands a new configuration's plugin the old one's state, by key: start afresh.
  const plugin = new Plugin<Swapped | null>({
    key: swappedKey,
    state: { init: () => null, apply: (tr, swapped) => swap(built, tr, swapped?.built === built ? swapped : null) },
  });
  const built: Built = { plugin, values, root, contents, given, plugins: [], made };
  builtOf.set(plugin, built);
  return built;
}

/** The configuration of each list of plugins, which every state of a configuration shares. */
const located = new WeakMap<readonly Plugin[], Built | null>();

/** The configuration `state` was made from. */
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

export function swappedIn(state: EditorState): Swapped | null {
  const swapped = swappedKey.getState(state);
  return swapped && swapped.built === locate(state) ? swapped : null;
}

const noContents: ReadonlyMap<Compartment, Extension> = new Map();

/** What each compartment of `state`'s configuration holds, swaps included. */
export const contentsOf = (state: EditorState): ReadonlyMap<Compartment, Extension> => swappedIn(state)?.contents ?? locate(state)?.contents ?? noContents;

/** A facet's value in `state`: `facet.get(state)`. */
function facetValue<I, O>(state: EditorState, facet: Facet<I, O>): O {
  const values = (swappedIn(state) ?? locate(state))?.values;
  if (!values?.has(facet)) return facet.default;
  const value = values.get(facet);
  return outputOf(facet, value instanceof Following ? value.valueIn(state) : value);
}

/**
 * The value of a facet with inputs that follow plugins' states (`facet.from`), in each state: the
 * same value while those plugins' states are the same.
 */
class Following {
  private last: { sources: readonly unknown[]; value: unknown } | null = null;

  constructor(
    private readonly facet: Facet<unknown, unknown>,
    private readonly inputs: readonly (Field | { value: unknown })[],
  ) {}

  valueIn(state: EditorState): unknown {
    if (this.last && this.sameSources(state, this.last.sources)) return this.last.value;
    const sources: unknown[] = [];
    for (const input of this.inputs) if ("sources" in input) sources.push(...input.sources(state));
    const combined = this.facet.combine(this.inputs.map((input) => ("sources" in input ? input.input(state) : input.value)));
    const value = this.last && this.facet.compare(this.last.value, combined) ? this.last.value : combined;
    this.last = { sources, value };
    return value;
  }

  /** Whether the plugins' states the inputs read in `state` are `sources`, read without making a list of them. */
  private sameSources(state: EditorState, sources: readonly unknown[]): boolean {
    let i = 0;
    for (const input of this.inputs) {
      if (!("sources" in input)) continue;
      for (const source of input.sources(state)) if (source !== sources[i++]) return false;
    }
    return i === sources.length;
  }
}

/** What a computed part adds: the list `computeN` made, or the one input `compute` did. */
const inputsOf = (part: Part, made: unknown): readonly unknown[] => (part.computed?.many && Array.isArray(made) ? made : [made]);

/** Keys and their commands. A key bound to `null` is taken from every lower keymap. */
export type KeyBindings = Readonly<Record<string, Command | null>>;

/**
 * Each facet's value from `groups`, its inputs, computing those `facet.compute` added; the facets in
 * `made` keep their inputs as given, since the configuration makes those (plugins, keymaps, rules)
 * itself, part by part. A value its facet's `compare` finds the same as the one in `previous` (the
 * configuration before) is that one.
 */
export function facetValues(
  schema: Schema,
  groups: ReadonlyMap<Facet<unknown, unknown>, readonly Part[]>,
  made: ReadonlySet<Facet<unknown, unknown>>,
  previous?: ReadonlyMap<Facet<unknown, unknown>, unknown>,
): Map<Facet<unknown, unknown>, unknown> {
  const values = new Map<Facet<unknown, unknown>, unknown>();
  const computing = new Set<Facet<unknown, unknown>>();
  const valueIn = (facet: Facet<unknown, unknown>): unknown => {
    const list = groups.get(facet);
    if (!list) return facet.default;
    if (values.has(facet)) return values.get(facet);
    if (computing.has(facet)) throw editorError("core/facet-cycle", `${facet.name} is computed from itself.`);
    computing.add(facet);
    // A computed input follows states when what it reads does: a plugin's state, or a facet that follows one.
    const follows = (part: Part) =>
      !!part.computed?.deps.some((dep) => dep instanceof PluginKey || (dep instanceof Facet && valueIn(dep) instanceof Following));
    if (list.some((part) => part.field || follows(part))) {
      if (made.has(facet)) throw editorError("core/static-facet", `${facet.name} makes the editor: its inputs can't follow a plugin's state.`);
      const following = new Following(
        facet,
        list.flatMap((part): (Field | { value: unknown })[] => {
          if (!part.computed) return [part.field ?? { value: part.value }];
          const { deps, get, many } = part.computed;
          if (!follows(part)) return inputsOf(part, computeInput(part.computed, schema, valueIn)).map((value) => ({ value }));
          if (many) throw editorError("core/static-facet", `${facet.name}'s inputs from \`computeN\` can't follow a plugin's state.`);
          // What it follows, in a state: each plugin's state, and each following facet's value there.
          const read = (state: EditorState) => (dep: Facet.Dependency) => {
            if (dep instanceof PluginKey) return dep.getState(state);
            const value = valueIn(dep);
            return value instanceof Following ? value.valueIn(state) : value;
          };
          return [
            {
              sources: (state: EditorState) => deps.map(read(state)),
              input: (state: EditorState) => get(computeContext(deps, schema, valueIn, state)),
            },
          ];
        }),
      );
      computing.delete(facet);
      values.set(facet, following);
      return following;
    }
    const inputs = list.flatMap((part) => {
      if (made.has(facet) && part.computed?.many)
        throw editorError("core/static-facet", `${facet.name} makes the editor: its inputs can't come from \`computeN\`.`);
      return part.computed && !made.has(facet) ? inputsOf(part, computeInput(part.computed, schema, valueIn)) : [part.value];
    });
    const combined = facet.combine(inputs);
    const old = previous?.get(facet);
    const value = previous?.has(facet) && !(old instanceof Following) && facet.compare(old, combined) ? old : combined;
    computing.delete(facet);
    values.set(facet, value);
    return value;
  };
  for (const facet of groups.keys()) valueIn(facet);
  return values;
}

/** A computed input, made with `valueIn` reading the facets it depends on. */
export const computeInput = ({ deps, get }: Computed, schema: Schema, valueIn: (facet: Facet<unknown, unknown>) => unknown): unknown =>
  get(computeContext(deps, schema, valueIn));

/**
 * What a computed input with dependencies `deps` is made with, in `state` when it depends on
 * plugins. Reading a facet or plugin not among them throws.
 */
export function computeContext(
  deps: readonly Facet.Dependency[],
  schema: Schema,
  valueIn: (facet: Facet<unknown, unknown>) => unknown,
  state?: EditorState,
): Facet.ComputeContext {
  return {
    schema,
    facet: <I, O>(facet: Facet<I, O>): O => {
      const f: Facet<unknown, unknown> = facet;
      if (!deps.some((dep) => dep === facet))
        throw editorError("core/undeclared-facet", `A computed input read ${f.name}, which isn't among its dependencies.`);
      const value = valueIn(f);
      if (!(value instanceof Following)) return outputOf(facet, value);
      // Only an input computed in a state reads a facet that follows one; `facetValues` makes it so.
      if (!state) throw editorError("core/static-facet", `${f.name} follows a plugin's state, which a facet the editor is made from can't read.`);
      return outputOf(facet, value.valueIn(state));
    },
    plugin: <T>(key: PluginKey<T>): T | undefined => {
      if (!state || !deps.includes(key))
        throw editorError("core/undeclared-facet", `A computed input read a plugin's state that isn't among its dependencies.`);
      return key.getState(state);
    },
  };
}

/**
 * Keymaps, highest precedence first: `keymap.of({ "Mod-b": toggleMark("bold") })`. Keys made from the
 * schema are computed: `keymap.compute([], ({ schema }) => ({ "Mod-b": toggleMark(schema.marks.strong) }))`.
 */
export const keymap = Facet.define<KeyBindings>({ name: "keymap" });
