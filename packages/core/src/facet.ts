import type { InputRule } from "prosemirror-inputrules";
import type { MarkSpec, NodeSpec } from "prosemirror-model";
import { type Command, type EditorState, Plugin, type Transaction } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import type { NodeAttrSpec, NodeAttrTarget } from "./builtins";
import type { Made } from "./resolve";
import { type AnyFacet, type CompartmentRef, type Extension, type ExtensionContext, leaf, makeExtension, type Part, type PluginSource } from "./extension";

/** How a facet's inputs become its value. */
export interface FacetConfig<I, O> {
  /** Its inputs, highest priority first, as one value. By default, the array of inputs. `combine([])` is the value when nothing adds to it. */
  combine?: (inputs: readonly I[]) => O;
  /** Whether two outputs are the same; a recomputed one that is keeps the old value. By default `===`, or the same items for the default `combine`. */
  compare?: (a: O, b: O) => boolean;
  /** An extension added, once, to any editor that has an input to this facet. */
  enables?: Extension;
  /** Only `of` inputs, no `derive`: its value is known while plugins are made (`ctx.facet(f)`). */
  static?: boolean;
  /** A name for debugging. */
  name?: string;
}

/**
 * An extension point: extensions add inputs with `of` (a value) or `derive` (a value read from each
 * state), and `facetValue(state, facet)` reads them combined, as CodeMirror's and Wordgard's facets.
 */
export interface Facet<I, O = readonly I[]> {
  readonly name: string;
  /** An extension that adds `value` to the facet. */
  of(value: I): Extension<never, never>;
  /**
   * An extension that adds a value read from the state. It is read again only when something it
   * read last time changed: the document, the selection, the stored marks, a plugin's state (through
   * its key's `getState`) or another facet's value. No list of dependencies to keep up to date.
   *
   * Only reads through the state it is given are tracked. What `get` reads through a closure (a
   * variable outside it, a ref, another state) is not, and a change to it alone doesn't read it
   * again: put such a value in a plugin's state, or in a compartment, and read it from there.
   */
  derive(get: (state: EditorState) => I): Extension<never, never>;
  /** Inputs as one value; `combine([])` is the default. */
  combine(inputs: readonly I[]): O;
  /** Whether two values are the same, so a recomputed one keeps the old. */
  compare(a: O, b: O): boolean;
  /** The value when nothing adds to the facet. */
  readonly default: O;
  /** What it adds to any editor that has an input to it. */
  readonly enables: Extension | undefined;
  /** Whether it takes only `of` inputs. */
  readonly static: boolean;
}

/** Two lists of the same items, in the same order. */
export const sameItems = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x, i) => x === b[i]);

let count = 0;

// Without `combine`, `O` is its default, the array of inputs, which a type parameter's default can't promise.
const inputsAsOutput = <I, O>(inputs: readonly I[]): O => inputs as unknown as O;

/** A value a facet's `combine` made, as that facet's output: a map or a slot that holds many facets' values can't keep each one's type. */
export const outputOf = <I, O>(_facet: Facet<I, O>, value: unknown): O => value as O;

/** A new facet: `const completionSources = defineFacet<CompletionSource>()`. */
export function defineFacet<I, O = readonly I[]>(config: FacetConfig<I, O> = {}): Facet<I, O> {
  const combine = config.combine ?? inputsAsOutput<I, O>;
  const compare =
    config.compare ?? (config.combine ? (a: O, b: O) => a === b : (a: O, b: O) => a === b || (Array.isArray(a) && Array.isArray(b) && sameItems(a, b)));
  let fallback: { value: O } | undefined;
  const withEnables = (input: Extension<never, never>): Extension<never, never> =>
    config.enables ? makeExtension({ parts: null, children: [input, config.enables], priority: undefined }) : input;
  const facet: Facet<I, O> = {
    name: config.name ?? `facet${++count}`,
    enables: config.enables,
    static: !!config.static,
    combine,
    compare,
    get default() {
      fallback ??= { value: combine([]) };
      return fallback.value;
    },
    of: (value) => withEnables(leaf({ facet, value })),
    derive: (get) => {
      if (config.static) throw new Error(`"${facet.name}" is static: add to it with of(), not derive().`);
      return withEnables(leaf({ facet, value: undefined, get }));
    },
  };
  return facet;
}

/** What a derived input read last time, so a transaction that changed none of it doesn't read it again. */
interface Reads {
  doc: boolean;
  selection: boolean;
  storedMarks: boolean;
  /**
   * Plugin states it read. `key.getState(state)` reads the state's own field for that plugin, so any
   * other own field read is one, whatever the plugin is called.
   */
  fields: Set<string>;
  /** Derived facets it read; static ones never change. */
  facets: boolean;
}

/** The reads of the derived input being computed now, for `facetValue` to note a facet read. */
let reading: Reads | null = null;

/** `get(state)`, noting what of the state it reads. */
function track<T>(get: (state: EditorState) => T, state: EditorState): { value: T; reads: Reads } {
  const reads: Reads = { doc: false, selection: false, storedMarks: false, fields: new Set(), facets: false };
  const seen = new Proxy(state, {
    get(target, prop) {
      if (prop === "doc" || prop === "tr") reads.doc = true;
      else if (prop === "selection") reads.selection = true;
      else if (prop === "storedMarks") reads.storedMarks = true;
      else if (typeof prop === "string" && prop !== "config" && Object.hasOwn(target, prop)) reads.fields.add(prop);
      return Reflect.get(target, prop, target);
    },
  });
  const outer = reading;
  reading = reads;
  try {
    return { value: get(seen), reads };
  } finally {
    reading = outer;
  }
}

/** Whether `tr` changed anything a derived input read. */
function changed(reads: Reads, tr: Transaction, old: EditorState, state: EditorState): boolean {
  if (reads.facets) return true;
  if (reads.doc && tr.docChanged) return true;
  if (reads.selection && (tr.docChanged || tr.selectionSet)) return true;
  if (reads.storedMarks && old.storedMarks !== state.storedMarks) return true;
  for (const field of reads.fields) if (Reflect.get(old, field) !== Reflect.get(state, field)) return true;
  return false;
}

/** One configuration: its facets' values that never change, and the inputs read from each state. */
export interface Built {
  plugin: Plugin<FacetState>;
  statics: Map<AnyFacet, unknown>;
  /** The inputs of each facet with a derived input. */
  dynamic: Map<AnyFacet, readonly Part[]>;
  /** What it was resolved from, for `compartment.reconfigure`: the whole tree, what each compartment holds, and the plugins it made. */
  root: Extension;
  contents: ReadonlyMap<CompartmentRef, Extension>;
  plugins: readonly Plugin[];
  /** What the editor's configurations have made, which its next configuration reuses. */
  made: Made;
}

/** A facet with a derived input, and what its inputs were in a state. */
interface Slot {
  facet: AnyFacet;
  inputs: readonly Part[];
  values: readonly unknown[];
  /** Per derived input, what it read. */
  reads: (Reads | null)[];
}

interface FacetState {
  /** Every derived facet's output. */
  outputs: Map<AnyFacet, unknown>;
  slots: readonly Slot[];
}

const builtOf = new WeakMap<Plugin, Built>();

function readSlot(facet: AnyFacet, inputs: readonly Part[], state: EditorState, prev: Slot | null, tr: Transaction | null, old: EditorState | null): Slot {
  const values: unknown[] = [];
  const reads: (Reads | null)[] = [];
  inputs.forEach((input, i) => {
    const read = prev?.reads[i];
    if (!input.get) {
      values.push(input.value);
      reads.push(null);
    } else if (prev && read && tr && old && !changed(read, tr, old, state)) {
      values.push(prev.values[i]);
      reads.push(read);
    } else {
      const { value, reads: r } = track(input.get, state);
      values.push(value);
      reads.push(r);
    }
  });
  return { facet, inputs, values, reads };
}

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

/**
 * The plugin that holds a configuration's facet values. A new configuration gets a new plugin, so
 * `state.reconfigure` starts it fresh rather than carrying old values over by key.
 */
export function facetsPlugin(
  groups: Map<AnyFacet, Part[]>,
  statics: Map<AnyFacet, unknown>,
  root: Extension,
  contents: ReadonlyMap<CompartmentRef, Extension>,
  made: Made,
): Built {
  const dynamic = new Map<AnyFacet, readonly Part[]>();
  for (const [facet, list] of groups) if (list.some((i) => i.get)) dynamic.set(facet, list);
  const plugin = new Plugin<FacetState>({
    state: {
      init(_, state) {
        const outputs = new Map<AnyFacet, unknown>();
        const slots = [...dynamic].map(([facet, inputs]) => {
          const s = readSlot(facet, inputs, state, null, null, null);
          outputs.set(facet, facet.combine(s.values));
          return s;
        });
        return { outputs, slots };
      },
      apply(tr, prev, old, state) {
        let outputs: Map<AnyFacet, unknown> | null = null;
        let next: Slot[] | null = null;
        prev.slots.forEach((before, n) => {
          const { facet } = before;
          const s = readSlot(facet, before.inputs, state, before, tr, old);
          if (sameItems(s.values, before.values)) return;
          next ??= [...prev.slots];
          next[n] = s;
          const out = facet.combine(s.values);
          if (facet.compare(out, prev.outputs.get(facet))) return;
          outputs ??= new Map(prev.outputs);
          outputs.set(facet, out);
        });
        return next ? { outputs: outputs ?? prev.outputs, slots: next } : prev;
      },
    },
  });
  const built: Built = { plugin, statics, dynamic, root, contents, plugins: [], made };
  builtOf.set(plugin, built);
  return built;
}

/** The facets plugin of a configuration, found once per `state.plugins` (which every state of a configuration shares). */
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
 * Values worked out for a state still being made, so every plugin asking while it is made reads
 * the derived inputs once. Its plugins' states are set in order, so a value is of the states set
 * when it was first asked for, as one plugin reading another's state in `init` or `apply` gets.
 */
const making = new WeakMap<EditorState, Map<AnyFacet, unknown>>();

/**
 * A facet's value in a state, as CodeMirror's `state.facet(f)`: `facetValue(state, completionSources)`.
 *
 * A derived input is read again when something it read changed: the states, facets and parts of
 * the document it read through the state it was given. What it reads otherwise (a closure, a
 * module's variable, another state) isn't tracked, so changing it changes nothing until something
 * tracked changes too.
 */
export function facetValue<I, O>(state: EditorState, facet: Facet<I, O>): O {
  const f: AnyFacet = facet;
  const built = locate(state);
  if (!built) return facet.default;
  if (built.statics.has(f)) return outputOf(facet, built.statics.get(f));
  const inputs = built.dynamic.get(f);
  if (!inputs) return facet.default;
  if (reading) reading.facets = true;
  const value = built.plugin.getState(state);
  if (value) return outputOf(facet, value.outputs.get(f));
  // A state still being made (another plugin's `init` or `apply` asking) has no value yet: work it out, once.
  let made = making.get(state);
  if (!made) making.set(state, (made = new Map()));
  if (!made.has(f)) made.set(f, f.combine(readSlot(f, inputs, state, null, null, null).values));
  return outputOf(facet, made.get(f));
}

/**
 * The component types of the UI framework that draws nodes and marks, which its package declares:
 * `@editor-components/react` makes them React components. Without one they are `unknown`.
 *
 * ```ts
 * declare module "@editor-components/core" {
 *   interface ComponentTypes { node: MyNodeComponent; mark: MyMarkComponent }
 * }
 * ```
 */
// biome-ignore lint/suspicious/noEmptyInterface: a framework's package fills it in, by declaration merging.
export interface ComponentTypes {}
/** What draws a node, as the framework declares it in `ComponentTypes`. */
export type NodeComponent = ComponentTypes extends { node: infer C } ? C : unknown;
/** What draws a mark, as the framework declares it in `ComponentTypes`. */
export type MarkComponent = ComponentTypes extends { mark: infer C } ? C : unknown;

/**
 * The built-in facets. Everything an editor is made of is an input to one of
 * these: the schema's nodes and marks, plugins, keys, input rules, node views. The `define*`
 * functions are shorthand for their `of`, and a plugin can read any of them with
 * `ctx.facet(facets.keymaps)` while it is made (all the keys bound, say, for a help panel). They are
 * static: the schema and plugins are fixed per configuration.
 */
export const facets = {
  /** Node types by name. The first (highest) of a name is the one in the schema; `doc` is the top node. */
  nodes: defineFacet<{ name: string; spec: NodeSpec }>({ static: true, name: "nodes" }),
  /** Mark types by name. The first (highest) of a name wins. */
  marks: defineFacet<{ name: string; spec: MarkSpec }>({ static: true, name: "marks" }),
  /** Attributes added to node types defined elsewhere. */
  nodeAttrs: defineFacet<{ type: NodeAttrTarget; attr: string; spec: NodeAttrSpec }>({ static: true, name: "nodeAttrs" }),
  /**
   * Marks, by name, that every node holding blocks (the document, a list item, a quote) allows on the
   * blocks in it, as node marks: a suggestion's insertion and deletion marks on a whole block. Nodes
   * of inline content allow every mark already.
   */
  blockMarks: defineFacet<readonly string[], readonly string[]>({
    static: true,
    combine: (lists) => [...new Set(lists.flat())],
    name: "blockMarks",
  }),
  /**
   * What a view dispatches in place of a transaction, applied in priority order: the one place a
   * transaction can be replaced, or dropped, before it applies. Recording an edit as a suggestion
   * replaces one; returning `null` drops it, and the filters after never see it. Unlike ProseMirror's
   * `filterTransaction`, a filter here runs once per dispatch, not on appended transactions.
   * `filterDispatch(state, tr)` applies them; `Editor.Root` does on every dispatch, and a plain view
   * calls it in its `dispatchTransaction`.
   */
  dispatchFilters: defineFacet<(tr: Transaction, state: EditorState) => Transaction | null>({ static: true, name: "dispatchFilters" }),
  /** ProseMirror plugins, highest priority first. */
  plugins: defineFacet<PluginSource>({ static: true, name: "plugins" }),
  /**
   * Keymaps, highest priority first: a key one handles never reaches a lower one, and a key one binds
   * to `null` is left out of every lower one. A function of the context is called as the editor is made.
   */
  keymaps: defineFacet<Readonly<Record<string, Command | null>> | ((ctx: ExtensionContext) => Readonly<Record<string, Command | null>>)>({
    static: true,
    name: "keymaps",
  }),
  /** Input rules, gathered into the editor's one input-rules plugin. */
  inputRules: defineFacet<InputRule | readonly InputRule[] | ((ctx: ExtensionContext) => InputRule | readonly InputRule[])>({
    static: true,
    name: "inputRules",
  }),
  /** Node views by node name. The first (highest) of a name wins. */
  nodeViews: defineFacet<{ name: string; view: NodeViewConstructor }>({ static: true, name: "nodeViews" }),
  /** A UI framework's components that draw nodes, by node name, handed back by `resolve` for the framework to render. */
  nodeComponents: defineFacet<{ name: string; component: NodeComponent }>({ static: true, name: "nodeComponents" }),
  /** A UI framework's components that draw marks, by mark name. */
  markComponents: defineFacet<{ name: string; component: MarkComponent }>({ static: true, name: "markComponents" }),
};
