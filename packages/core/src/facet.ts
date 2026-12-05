import { type EditorState, Plugin } from "prosemirror-state";
import { type AnyFacet, type Extension, type FacetInput, leaf, union } from "./extension";

/** How a facet's inputs become its value. */
export interface FacetConfig<I, O> {
  /** Its inputs, highest priority first, as one value. By default, the array of inputs. `combine([])` is the value when nothing adds to it. */
  combine?: (inputs: readonly I[]) => O;
  /** Whether two outputs are the same; a recomputed one that is keeps the old value. By default `===`, or the same items for the default `combine`. */
  compare?: (a: O, b: O) => boolean;
  /** An extension added, once, to any editor that has an input to this facet. */
  enables?: Extension;
  /** A name for debugging. */
  name?: string;
}

/**
 * An extension point: extensions add inputs with `of` (a value) or `derive` (a value read from each
 * state), and `facetValue(state, facet)` reads them combined. As CodeMirror's `Facet`.
 */
export interface Facet<I, O = readonly I[]> {
  readonly name: string;
  /** An extension that adds `value` to the facet. */
  of(value: I): Extension;
  /** An extension that adds a value read from each state; it is read again on every transaction. */
  derive(get: (state: EditorState) => I): Extension;
  /** Inputs as one value; `combine([])` is the default. */
  combine(inputs: readonly I[]): O;
  /** The value when nothing adds to the facet. */
  readonly default: O;
}

const sameItems = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

let count = 0;

/** A new facet: `const completionSources = defineFacet<CompletionSource>()`. */
export function defineFacet<I, O = readonly I[]>(config: FacetConfig<I, O> = {}): Facet<I, O> {
  const combine = config.combine ?? ((inputs: readonly I[]) => inputs as unknown as O);
  const compare =
    config.compare ?? (config.combine ? (a: O, b: O) => a === b : (a: O, b: O) => sameItems(a as unknown as unknown[], b as unknown as unknown[]));
  let fallback: { value: O } | undefined;
  const withEnables = (input: Extension) => (config.enables ? union(input, config.enables) : input);
  const facet: Facet<I, O> & AnyFacet = {
    name: config.name ?? `facet${++count}`,
    enables: config.enables,
    combine,
    compare: compare as (a: unknown, b: unknown) => boolean,
    get default() {
      fallback ??= { value: combine([]) };
      return fallback.value;
    },
    of: (value) => withEnables(leaf({ kind: "facet", facet, value })),
    derive: (get) => withEnables(leaf({ kind: "facet", facet, value: undefined, get })),
  } as Facet<I, O> & AnyFacet;
  return facet;
}

/** One configuration's facets: outputs that never change, and the inputs read from each state. */
interface Built {
  plugin: Plugin<FacetState>;
  statics: Map<AnyFacet, unknown>;
  /** Facets with a derived input, by their index in `FacetState.inputs`. */
  dynamic: Map<AnyFacet, number>;
  slots: { facet: AnyFacet; inputs: FacetInput[] }[];
}

interface FacetState {
  /** Every facet's output, static ones included. */
  outputs: Map<AnyFacet, unknown>;
  /** Each dynamic facet's last inputs, to skip `combine` when none changed. */
  inputs: readonly (readonly unknown[])[];
}

const builtOf = new WeakMap<Plugin, Built>();

const read = (inputs: readonly FacetInput[], state: EditorState) => inputs.map((i) => (i.get ? i.get(state) : i.value));

/**
 * The plugin that holds a configuration's facet values. It is made once per configuration (`resolve`
 * caches it), and a new configuration gets a new plugin, so `state.reconfigure` starts it fresh
 * rather than carrying the old values over by key.
 */
export function facetsPlugin(inputs: readonly FacetInput[]): Plugin {
  const byFacet = new Map<AnyFacet, FacetInput[]>();
  for (const input of inputs) {
    const list = byFacet.get(input.facet);
    if (list) list.push(input);
    else byFacet.set(input.facet, [input]);
  }
  const statics = new Map<AnyFacet, unknown>();
  const dynamic = new Map<AnyFacet, number>();
  const slots: Built["slots"] = [];
  for (const [facet, list] of byFacet) {
    if (list.some((i) => i.get)) {
      dynamic.set(facet, slots.length);
      slots.push({ facet, inputs: list });
    } else statics.set(facet, facet.combine(list.map((i) => i.value)));
  }
  const plugin = new Plugin<FacetState>({
    state: {
      init(_, state) {
        const outputs = new Map(statics);
        const values = slots.map((slot) => read(slot.inputs, state));
        slots.forEach((slot, n) => {
          outputs.set(slot.facet, slot.facet.combine(values[n]!));
        });
        return { outputs, inputs: values };
      },
      apply(_tr, prev, _old, state) {
        if (!slots.length) return prev;
        let outputs: Map<AnyFacet, unknown> | null = null;
        let inputs: (readonly unknown[])[] | null = null;
        slots.forEach((slot, n) => {
          const values = read(slot.inputs, state);
          if (sameItems(values, prev.inputs[n]!)) return;
          inputs ??= [...prev.inputs];
          inputs[n] = values;
          const out = slot.facet.combine(values);
          if (slot.facet.compare(out, prev.outputs.get(slot.facet))) return;
          outputs ??= new Map(prev.outputs);
          outputs.set(slot.facet, out);
        });
        return inputs ? { outputs: outputs ?? prev.outputs, inputs } : prev;
      },
    },
  });
  builtOf.set(plugin, { plugin, statics, dynamic, slots });
  return plugin;
}

/** The facets plugin of a configuration, found once per `state.plugins` (which every state of a configuration shares). */
const located = new WeakMap<readonly Plugin[], Built | null>();

function locate(state: EditorState): Built | null {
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

/** A facet's value in a state, as CodeMirror's `state.facet(f)`: `facetValue(state, completionSources)`. */
export function facetValue<I, O>(state: EditorState, facet: Facet<I, O>): O {
  const f = facet as unknown as AnyFacet;
  const built = locate(state);
  if (!built) return facet.default;
  if (built.statics.has(f)) return built.statics.get(f) as O;
  const n = built.dynamic.get(f);
  if (n === undefined) return facet.default;
  const value = built.plugin.getState(state);
  // A state still being made (another plugin's `init` or `apply` asking) has no value yet: work it out.
  return (value ? value.outputs.get(f) : f.combine(read(built.slots[n]!.inputs, state))) as O;
}
