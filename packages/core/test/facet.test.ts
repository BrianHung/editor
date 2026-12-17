import type { Schema } from "prosemirror-model";
import { EditorState, Plugin } from "prosemirror-state";
import { describe, expect, expectTypeOf, test } from "vitest";
import {
  combineConfig,
  createState,
  defineCommand,
  defineCompartment,
  defineFacet,
  defineKeymap,
  defineMarks,
  defineNodes,
  definePlugin,
  facetValue,
  Priority,
  resolveExtension,
  union,
  withPriority,
} from "../src";
import { keymap } from "../src/internal";

const base = defineNodes({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

describe("facets", () => {
  test("inputs combine highest priority first, then in the order given; nothing added gives combine([])", () => {
    const names = defineFacet<string>();
    const first = defineFacet<string, string>({ combine: (inputs) => inputs[0] ?? "none" });
    const state = createState(
      union(base, names.of("a"), withPriority(names.of("b"), Priority.high), names.of("c"), withPriority(union(names.of("d"), first.of("x")), Priority.low)),
    );
    expect(facetValue(state, names)).toEqual(["b", "a", "c", "d"]);
    expect(facetValue(state, first)).toBe("x");
    expect(facetValue(createState(base), first)).toBe("none");
  });

  test("enables adds its extension once, however many inputs there are", () => {
    let made = 0;
    const plugin = definePlugin(() => {
      made++;
      return new Plugin({});
    });
    const items = defineFacet<string>({ enables: plugin });
    const resolved = resolveExtension(union(base, items.of("a"), items.of("b"), withPriority(items.of("c"), Priority.high)));
    expect(made).toBe(1);
    // That plugin, the click count, the transaction log and the configuration's own.
    expect(resolved.plugins).toHaveLength(4);
  });

  test("state.reconfigure gives a new configuration fresh values", () => {
    const names = defineFacet<string>();
    const a = union(base, names.of("a"));
    const state = createState(a);
    // The same configuration resolves to the same plugins, so they keep their state.
    expect(resolveExtension(a, { schema: state.schema, state }).plugins).toEqual(state.plugins);
    const other = state.reconfigure({ plugins: resolveExtension(union(base, names.of("b"), names.of("c")), { schema: state.schema }).plugins });
    expect(facetValue(other, names)).toEqual(["b", "c"]);
    expect(facetValue(state, names)).toEqual(["a"]);
    const none = state.reconfigure({ plugins: [] });
    expect(facetValue(none, names)).toEqual([]);
    expect(facetValue(EditorState.create({ schema: state.schema }), names)).toEqual([]);
  });
});

describe("reading facets while plugins are made", () => {
  test("a plugin reads them while it is made", () => {
    let bound: string[] = [];
    const help = definePlugin((ctx) => {
      bound = ctx.facet(keymap).flatMap((k) => Object.keys(k));
      return [];
    });
    resolveExtension(union(base, help, defineKeymap({ "Mod-b": () => true }), defineKeymap({ "Mod-i": () => true })));
    expect(bound).toEqual(["Mod-b", "Mod-i"]);
  });
});

describe("compartments", () => {
  test("reconfigure swaps what one holds and keeps everything else", () => {
    const mode = defineCompartment();
    const label = defineFacet<string, string>({ combine: (inputs) => inputs[0] ?? "" });
    const outside = new Plugin({});
    let state = createState(union(base, mode.of(label.of("edit"))));
    state = state.reconfigure({ plugins: [...state.plugins, outside] });
    const next = mode.reconfigure(state, label.of("view"));
    expect(facetValue(next, label)).toBe("view");
    expect(next.plugins).toContain(outside);
    expect(next.doc).toBe(state.doc);
    expect(facetValue(mode.reconfigure(next, label.of("edit")), label)).toBe("edit");
  });

  test("a transaction swaps a compartment's facet values, out of history, and a reconfiguration starts from the swap", () => {
    const mode = defineCompartment();
    const label = defineFacet<string, string>({ combine: (inputs) => inputs[0] ?? "" });
    const state = createState(union(base, mode.of(label.of("edit"))));
    const plugins = state.plugins;
    expect(mode.swap(label.of("view"))(state)).toBe(true);
    let tr = state.tr;
    mode.swap(label.of("view"))(state, (t) => (tr = t));
    const next = state.apply(tr);
    expect(facetValue(next, label)).toBe("view");
    expect(next.plugins).toBe(plugins);
    expect(tr.getMeta("addToHistory")).toBe(false);
    const held = mode.get(next);
    expect(held && mode.swap(held)(next)).toBe(false);
    expect(facetValue(mode.reconfigure(next, label.of("comment")), label)).toBe("comment");
    expect(facetValue(next.reconfigure({ plugins: resolveExtension(union(base, mode.of(label.of("edit"))), { schema: next.schema }).plugins }), label)).toBe(
      "edit",
    );
    expect(defineCompartment().swap(label.of("x"))(state)).toBe(false);
  });

  test("a swap that would change plugins or keys throws: only a reconfiguration makes those", () => {
    const slot = defineCompartment();
    const state = createState(union(base, slot.of(defineKeymap({}))));
    expect(() => slot.swap(defineKeymap({ "Mod-b": () => true }))(state)).toThrow(/reconfigure/);
  });

  test("a plugin that read a facet is made again when a compartment changes it", () => {
    const names = defineFacet<string>();
    const slot = defineCompartment();
    const seen: (readonly string[])[] = [];
    const reader = definePlugin((ctx) => {
      seen.push(ctx.facet(names));
      return [];
    });
    let state = createState(union(base, reader, slot.of(names.of("a"))));
    state = slot.reconfigure(state, union(names.of("a"), names.of("b")));
    expect(seen.at(-1)).toEqual(["a", "b"]);
  });
});

describe("types", () => {
  test("the schema knows the names of its nodes and marks", () => {
    const { schema } = resolveExtension(union(base, defineMarks({ strong: { toDOM: () => ["strong", 0] } })));
    expectTypeOf(schema).toEqualTypeOf<Schema<"doc" | "paragraph" | "text", "strong">>();
  });
});

describe("named commands", () => {
  test("handlers run by priority until one applies, then the fallback", () => {
    const seen: string[] = [];
    const step =
      (name: string, applies = false) =>
      () => {
        seen.push(name);
        return applies;
      };
    const go = defineCommand({ name: "go", fallback: step("fallback", true) });
    const state = createState(
      union(
        base,
        go.handler(step("default")),
        withPriority(go.handler(step("high")), Priority.high),
        withPriority(go.handler(step("lowest")), Priority.lowest),
      ),
    );
    expect(go(state)).toBe(true);
    expect(seen).toEqual(["high", "default", "lowest", "fallback"]);
    seen.length = 0;
    const stops = createState(union(base, go.handler(step("first", true)), go.handler(step("second"))));
    expect(go(stops)).toBe(true);
    expect(seen).toEqual(["first"]);
  });

  test("a handler alone binds the command's keys, once", () => {
    const go = defineCommand({ name: "go", keys: ["Mod-g"] });
    const { plugins } = resolveExtension(
      union(
        base,
        go.handler(() => true),
        go.handler(() => false),
      ),
    );
    // The keymap, the click count, the transaction log and the configuration's own.
    expect(plugins).toHaveLength(4);
    // Every editor has the click count, the transaction log (for listeners added while it runs), and
    // a plugin that marks its configuration, so facets and compartments can find it.
    expect(resolveExtension(base).plugins).toHaveLength(3);
  });
});

test("combineConfig takes each option from the first input that sets it, else its default", () => {
  interface Options {
    limit?: number | undefined;
    label?: string | null | undefined;
  }
  const inputs: Options[] = [{ limit: undefined }, { label: null }, { limit: 5, label: "lower" }];
  const combined = combineConfig(inputs, { limit: 10, label: "none" });
  expect(combined).toEqual({ limit: 5, label: null });
  expectTypeOf(combined).toEqualTypeOf<{ limit: number; label: string | null }>();
  expect(combineConfig<Options, { limit: 10; label: undefined }>([], { limit: 10, label: undefined })).toEqual({ limit: 10, label: undefined });
});
