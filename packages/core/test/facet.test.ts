import type { Schema } from "prosemirror-model";
import { EditorState, Plugin, PluginKey } from "prosemirror-state";
import { describe, expect, expectTypeOf, test } from "vitest";
import {
  createState,
  defineCommand,
  defineCompartment,
  defineFacet,
  defineKeymap,
  defineMarks,
  defineNodes,
  definePlugin,
  facetValue,
  facets,
  Priority,
  resolve,
  union,
  withPriority,
} from "../src";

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

  test("a derived input is read again on each transaction, and an equal output keeps the old value", () => {
    let combined = 0;
    const size = defineFacet<number, { size: number }>({
      combine: (inputs) => {
        combined++;
        return { size: inputs[0] ?? 0 };
      },
      compare: (a, b) => a.size === b.size,
    });
    let state = createState(
      union(
        base,
        size.derive((s) => s.doc.content.size),
      ),
    );
    const before = facetValue(state, size);
    expect(before.size).toBe(2);
    state = state.apply(state.tr.setMeta("x", 1));
    expect(facetValue(state, size)).toBe(before);
    state = state.apply(state.tr.insertText("hi", 1));
    expect(facetValue(state, size).size).toBe(4);
    // A transaction that changes no input doesn't combine again.
    const runs = combined;
    state = state.apply(state.tr.setMeta("x", 2));
    expect(combined).toBe(runs);
  });

  test("enables adds its extension once, however many inputs there are", () => {
    let made = 0;
    const plugin = definePlugin(() => {
      made++;
      return new Plugin({});
    });
    const items = defineFacet<string>({ enables: plugin });
    const { plugins } = resolve(union(base, items.of("a"), items.of("b"), withPriority(items.of("c"), Priority.high)));
    expect(made).toBe(1);
    // That plugin, the click count, the transaction log and the facets plugin.
    expect(plugins).toHaveLength(4);
  });

  test("state.reconfigure gives a new configuration fresh values", () => {
    const names = defineFacet<string>();
    const a = union(base, names.of("a"));
    const state = createState(a);
    // The same configuration resolves to the same plugins, so they keep their state.
    expect(resolve(a, state.schema, { state }).plugins).toEqual(state.plugins);
    const other = state.reconfigure({ plugins: resolve(union(base, names.of("b"), names.of("c")), state.schema).plugins });
    expect(facetValue(other, names)).toEqual(["b", "c"]);
    expect(facetValue(state, names)).toEqual(["a"]);
    const none = state.reconfigure({ plugins: [] });
    expect(facetValue(none, names)).toEqual([]);
    expect(facetValue(EditorState.create({ schema: state.schema }), names)).toEqual([]);
  });
});

describe("derive", () => {
  test("reads again only when something it read changed", () => {
    const key = new PluginKey<number>("count");
    const counter = definePlugin(new Plugin({ key, state: { init: () => 0, apply: (tr, n) => (tr.getMeta(key) ? n + 1 : n) } }));
    let reads = 0;
    const count = defineFacet<number, number>({ combine: (inputs) => inputs[0] ?? 0 });
    let state = createState(
      union(
        base,
        counter,
        count.derive((s) => (reads++, key.getState(s) ?? 0)),
      ),
    );
    const start = reads;
    state = state.apply(state.tr.insertText("typing", 1));
    expect(reads).toBe(start);
    state = state.apply(state.tr.setMeta(key, true));
    expect(reads).toBe(start + 1);
    expect(facetValue(state, count)).toBe(1);
  });
  test("plugins asking while a state is made read its derived inputs once between them, besides the facet's own read", () => {
    let reads = 0;
    const size = defineFacet<number, number>({ combine: (inputs) => inputs[0] ?? 0 });
    const asking = () =>
      definePlugin(
        new Plugin({
          state: { init: (_, state) => facetValue(state, size), apply: (_tr, _v, _old, state) => facetValue(state, size) },
        }),
      );
    let state = createState(
      union(
        asking(),
        asking(),
        asking(),
        base,
        size.derive((s) => (reads++, s.doc.content.size)),
      ),
    );
    expect(reads).toBe(2);
    reads = 0;
    state = state.apply(state.tr.insertText("x", 1));
    expect(reads).toBe(2);
    expect(facetValue(state, size)).toBe(state.doc.content.size);
  });
});

describe("static facets", () => {
  test("a plugin reads them while it is made", () => {
    let bound: string[] = [];
    const help = definePlugin((ctx) => {
      bound = ctx.facet(facets.keymaps).flatMap((k) => Object.keys(k));
      return [];
    });
    resolve(union(base, help, defineKeymap({ "Mod-b": () => true }), defineKeymap({ "Mod-i": () => true })));
    expect(bound).toEqual(["Mod-b", "Mod-i"]);
    expect(() => defineFacet({ static: true }).derive(() => 1)).toThrow(/static/);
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

  test("a plugin that read a static facet is made again when a compartment changes it", () => {
    const names = defineFacet<string>({ static: true });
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
    const { schema } = resolve(union(base, defineMarks({ strong: { toDOM: () => ["strong", 0] } })));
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
    const { plugins } = resolve(
      union(
        base,
        go.handler(() => true),
        go.handler(() => false),
      ),
    );
    // The keymap, the click count, the transaction log and the facets plugin.
    expect(plugins).toHaveLength(4);
    // Every editor has the click count, the transaction log (for listeners added while it runs), and
    // the facets plugin, so compartments can find their configuration.
    expect(resolve(base).plugins).toHaveLength(3);
  });
});
