import { EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { describe, expect, expectTypeOf, test } from "vitest";
import { Command, Compartment, createState, Facet, keymap, nodeSpecs, plugin, Prec, StateEffect } from "../src";
import { resolveExtension, settle } from "../src/binding";
import { stateOf } from "@editor-components/test-utils";
import { history, undoDepth } from "prosemirror-history";

const base = nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

describe("facets", () => {
  test("inputs combine by priority, then order", () => {
    // inputs combine highest priority first, then in the order given; nothing added gives combine([])
    const names = Facet.define<string>({ name: "names" });
    const first = Facet.define<string, string>({ name: "first", combine: (inputs) => inputs[0] ?? "none" });
    const state = createState([base, names.of("a"), Prec.high(names.of("b")), names.of("c"), Prec.low([names.of("d"), first.of("x")])]);
    expect(names.get(state)).toEqual(["b", "a", "c", "d"]);
    expect(first.get(state)).toBe("x");
    expect(first.get(createState(base))).toBe("none");
  });

  test("an array of extensions, nested at any depth, is an extension", () => {
    const names = Facet.define<string>({ name: "names" });
    const held = Compartment.define("held");
    const state = createState([base, [names.of("a"), [[names.of("b")], []]], held.of([names.of("c"), names.of("d")])]);
    expect(names.get(state)).toEqual(["a", "b", "c", "d"]);
    const swapped = state.apply(StateEffect.add(state.tr, held.reconfigure([[names.of("e")]])));
    expect(names.get(swapped)).toEqual(["a", "b", "e"]);
    expect(() => createState([base, {} as never])).toThrow(/list extensions in an array/);
  });

  test("enables adds its extension once", () => {
    let made = 0;
    const counting = plugin.compute([], () => {
      made++;
      return new Plugin({});
    });
    const items = Facet.define<string>({ name: "items", enables: counting });
    const resolved = resolveExtension([base, items.of("a"), items.of("b"), Prec.high(items.of("c"))]);
    expect(made).toBe(1);
    // That plugin, the control keys, the click count, the view's events, the transaction log, the measure cycle, the announcements and the configuration's own.
    expect(resolved.plugins).toHaveLength(8);
  });

  test("state.reconfigure gives a new configuration fresh values", () => {
    const names = Facet.define<string>({ name: "names" });
    const a = [base, names.of("a")];
    const state = createState(a);
    // The same configuration resolves to the same plugins, so they keep their state.
    expect(resolveExtension(a, { schema: state.schema, state }).plugins).toEqual(state.plugins);
    const other = state.reconfigure({ plugins: resolveExtension([base, names.of("b"), names.of("c")], { schema: state.schema }).plugins });
    expect(names.get(other)).toEqual(["b", "c"]);
    expect(names.get(state)).toEqual(["a"]);
    const none = state.reconfigure({ plugins: [] });
    expect(names.get(none)).toEqual([]);
    expect(names.get(EditorState.create({ schema: state.schema }))).toEqual([]);
  });
});

describe("computed inputs", () => {
  test("a plugin computed from a facet reads its value", () => {
    let bound: string[] = [];
    const help = plugin.compute([keymap], (ctx) => {
      bound = ctx.facet(keymap).flatMap((k) => Object.keys(k));
      return [];
    });
    resolveExtension([base, help, keymap.of({ "Mod-b": () => true }), keymap.of({ "Mod-i": () => true })]);
    expect(bound).toEqual(["Mod-b", "Mod-i"]);
  });

  test("a facet's input computed from another follows it", () => {
    const names = Facet.define<string>({ name: "names" });
    const count = Facet.define<number, number>({ name: "count", combine: (inputs) => inputs.reduce((a, b) => a + b, 0) });
    const state = createState([base, count.compute([names], (ctx) => ctx.facet(names).length), names.of("a"), names.of("b"), count.of(10)]);
    expect(count.get(state)).toBe(12);
  });

  test("computeN adds any number of inputs from another facet", () => {
    const levels = Facet.define<number, number>({ name: "levels", combine: (inputs) => Math.max(0, ...inputs) });
    const names = Facet.define<string>({ name: "names" });
    const each = names.computeN([levels], (ctx) => Array.from({ length: ctx.facet(levels) }, (_, i) => `level ${i + 1}`));
    expect(names.get(createState([base, names.of("first"), each, levels.of(2), names.of("last")]))).toEqual(["first", "level 1", "level 2", "last"]);
    expect(names.get(createState([base, each]))).toEqual([]);
  });

  test("reading a facet it doesn't depend on throws", () => {
    const names = Facet.define<string>({ name: "names" });
    const other = Facet.define<string>({ name: "other" });
    const count = Facet.define<number>({ name: "count" });
    expect(() => createState([base, count.compute([names], (ctx) => ctx.facet(other).length)])).toThrow(
      expect.objectContaining({ code: "core/undeclared-facet" }),
    );
  });

  test("a static facet's inputs can't be computed", () => {
    expect(() => nodeSpecs.compute([], () => ({}))).toThrow(expect.objectContaining({ code: "core/static-facet" }));
  });
});

describe("compartments", () => {
  /** `state` after a transaction carrying `effect`, settled as a view's dispatch settles it. */
  const run = (state: EditorState, effect: StateEffect<unknown>): EditorState => settle(state.apply(StateEffect.add(state.tr, effect)));

  test("reconfigure is an effect that changes one value", () => {
    const mode = Compartment.define("mode");
    const label = Facet.define<string, string>({ name: "label", combine: (inputs) => inputs[0] ?? "" });
    const outside = new Plugin({});
    let state = createState([base, mode.of(label.of("edit"))]);
    state = state.reconfigure({ plugins: [...state.plugins, outside] });
    // It rides in any transaction, one with steps too.
    const tr = StateEffect.add(state.tr, mode.reconfigure(label.of("view")));
    // Facet values change as the transaction applies, with no new configuration.
    const next = state.apply(tr);
    expect(label.get(next)).toBe("view");
    expect(next.plugins).toBe(state.plugins);
    expect(next.plugins).toContain(outside);
    expect(next.doc).toBe(state.doc);
    const typed = next.apply(StateEffect.add(next.tr.insertText("x", 1), mode.reconfigure(label.of("edit"))));
    expect(label.get(typed)).toBe("edit");
    expect(typed.doc.textContent).toContain("x");
    // A compartment the state hasn't changes nothing.
    expect(label.get(state.apply(StateEffect.add(state.tr, Compartment.define("elsewhere").reconfigure(label.of("x")))))).toBe("edit");
  });

  test("a plugin state reads the value in the same transaction", () => {
    // a plugin's state reads the reconfigured value in the transaction that reconfigures it
    const mode = Compartment.define("mode");
    const label = Facet.define<string, string>({ name: "label", combine: (inputs) => inputs[0] ?? "" });
    const reader = plugin.of(new Plugin({ state: { init: (_, state) => label.get(state), apply: (_tr, _value, _old, state) => label.get(state) } }));
    const state = run(createState([base, reader, mode.of(label.of("edit"))]), mode.reconfigure(label.of("view")));
    expect(state.plugins.map((p) => p.getState(state))).toContain("view");
  });

  test("a rebuilt configuration starts from reconfigured values", () => {
    const mode = Compartment.define("mode");
    const label = Facet.define<string, string>({ name: "label", combine: (inputs) => inputs[0] ?? "" });
    const next = run(createState([base, mode.of(label.of("edit"))]), mode.reconfigure(label.of("view")));
    const root = [base, mode.of(label.of("edit"))];
    expect(label.get(next.reconfigure({ plugins: resolveExtension(root, { schema: next.schema }).plugins }))).toBe("edit");
    expect(label.get(next.reconfigure({ plugins: resolveExtension(root, { schema: next.schema, state: next }).plugins }))).toBe("view");
  });

  test("key reconfiguration applies once the state settles", () => {
    const slot = Compartment.define("slot");
    const bold = () => true;
    const state = createState([base, slot.of(keymap.of({}))]);
    let applied = state;
    applied = state.apply(StateEffect.add(state.tr, slot.reconfigure(keymap.of({ "Mod-b": bold }))));
    expect(applied.plugins).toBe(state.plugins);
    const settled = settle(applied);
    expect(settled.plugins).not.toBe(state.plugins);
    expect(settle(settled)).toBe(settled);
    expect(slot.get(settled)).toBe(slot.get(applied));
  });

  test("adding a node by reconfiguration throws", () => {
    // a reconfiguration that adds a node throws: the schema is fixed when the state is made
    const slot = Compartment.define("slot");
    const state = createState([base, slot.of([])]);
    expect(() => run(state, slot.reconfigure(nodeSpecs.of({ figure: { content: "text*" } })))).toThrow(expect.objectContaining({ code: "core/not-in-schema" }));
  });

  test("a plugin that read a facet is rebuilt on change", () => {
    const names = Facet.define<string>({ name: "names" });
    const slot = Compartment.define("slot");
    const seen: (readonly string[])[] = [];
    const reader = plugin.compute([names], (ctx) => {
      seen.push(ctx.facet(names));
      return [];
    });
    const state = run(createState([base, reader, slot.of(names.of("a"))]), slot.reconfigure([names.of("a"), names.of("b")]));
    expect(seen.at(-1)).toEqual(["a", "b"]);
    expect(names.get(state)).toEqual(["a", "b"]);
  });
});

describe("named commands", () => {
  test("handlers run by priority, then the fallback", () => {
    const seen: string[] = [];
    const step =
      (name: string, applies = false) =>
      () => {
        seen.push(name);
        return applies;
      };
    const go = Command.define({ name: "go", fallback: step("fallback", true) });
    const state = createState([base, go.handler.of(step("default")), Prec.high(go.handler.of(step("high"))), Prec.lowest(go.handler.of(step("lowest")))]);
    expect(go(state)).toBe(true);
    expect(seen).toEqual(["high", "default", "lowest", "fallback"]);
    seen.length = 0;
    const stops = createState([base, go.handler.of(step("first", true)), go.handler.of(step("second"))]);
    expect(go(stops)).toBe(true);
    expect(seen).toEqual(["first"]);
  });

  test("a handler alone binds the command's keys, once", () => {
    const go = Command.define({ name: "go", keys: ["Mod-g"] });
    const { plugins } = resolveExtension([base, go.handler.of(() => true), go.handler.of(() => false)]);
    // The keymap, the control keys, the click count, the view's events, the transaction log, the measure cycle, the announcements and the configuration's own.
    expect(plugins).toHaveLength(8);
    // Every editor has the control keys (a key on a node view's button is the button's), the click
    // count, the view's events (what a transaction is dispatched for), the transaction log (for
    // listeners added while it runs), the measure cycle, the announcements' live region, and a plugin
    // that marks its configuration, so facets and compartments can find it.
    expect(resolveExtension(base).plugins).toHaveLength(7);
  });
});

test("combineConfig merges options and flags conflicts", () => {
  // combineConfig takes each option from the input that sets it, else its default; two different values conflict unless merged
  interface Options {
    limit?: number | undefined;
    label?: string | null | undefined;
  }
  // What the facet gives, which its `combine` is typed by, as CodeMirror's `combineConfig<Config>` is.
  interface Config {
    limit: number;
    label: string | null;
  }
  const inputs: Options[] = [{ limit: undefined }, { label: null }, { limit: 5, label: null }];
  const combined = Facet.combineConfig<Config>(inputs, { limit: 10, label: "none" });
  expect(combined).toEqual({ limit: 5, label: null });
  expectTypeOf(combined).toEqualTypeOf<Config>();
  const facet = Facet.define<Options, Config>({ name: "options", combine: (given) => Facet.combineConfig(given, { limit: 10, label: "none" }) });
  expectTypeOf(facet.get).returns.toEqualTypeOf<Config>();
  const conflicting: Options[] = [{ limit: 5 }, { limit: 7 }];
  expect(() => Facet.combineConfig<Config>(conflicting, { limit: 10, label: "none" })).toThrow(expect.objectContaining({ code: "core/config-conflict" }));
  expect(Facet.combineConfig<Config>(conflicting, { limit: 10, label: "none" }, { limit: Math.max })).toEqual({ limit: 7, label: "none" });
});

test("combineConfig keeps each option and throws on conflicts", () => {
  // Random inputs against the contract read off CodeMirror's loop: per key, the defined values in input order.
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 16807) % 2147483647;
    return seed % n;
  };
  const keys = ["a", "b", "c", "d"];
  const merged = new Set(["c"]);
  for (let run = 0; run < 500; run++) {
    const inputs = Array.from({ length: random(4) }, () => {
      const input: Record<string, number | undefined> = {};
      for (const key of keys) if (random(2)) input[key] = random(3) ? random(3) : undefined;
      return input;
    });
    const defaults: Record<string, number> = {};
    for (const key of keys) if (random(2)) defaults[key] = 10;
    const expected: Record<string, number | undefined> = {};
    const conflicts: string[] = [];
    for (const key of keys) {
      const given = inputs.filter((input) => key in input).map((input) => input[key]);
      const values = given.filter((value) => value !== undefined);
      let value = values[0];
      for (const next of values.slice(1))
        if (next !== value) {
          if (merged.has(key)) value = Math.max(value as number, next);
          else conflicts.push(key);
        }
      if (value !== undefined) expected[key] = value;
      else if (key in defaults) expected[key] = defaults[key];
      else if (given.length) expected[key] = undefined;
    }
    const combine = () => Facet.combineConfig<Record<string, number | undefined>>(inputs, defaults, { c: (a, b) => Math.max(a ?? 0, b ?? 0) });
    if (!conflicts.length) expect(combine()).toEqual(expected);
    else {
      expect(combine).toThrow(RangeError);
      expect(combine).toThrow(new RegExp(`field "(${conflicts.join("|")})"`));
    }
  }
});

test("an input from a plugin's state follows that state", () => {
  const counter = new PluginKey<number>("counter");
  const count = new Plugin<number>({ key: counter, state: { init: () => 0, apply: (tr, n) => (tr.docChanged ? n + 1 : n) } });
  const counts = Facet.define<number>({ name: "counts" });
  let state = createState([base, plugin.of(count), counts.of(10), counts.from(counter, (n) => n ?? -1)]);
  expect(counts.get(state)).toEqual([10, 0]);
  const before = counts.get(state);
  state = state.apply(state.tr.setMeta("nothing", true));
  expect(counts.get(state)).toBe(before);
  state = state.apply(state.tr.insertText("a", 1));
  expect(counts.get(state)).toEqual([10, 1]);
  // A computed input that reads it follows the plugin's state too; plugins can't be made from it.
  const total = Facet.define<number, number>({ name: "total", combine: (inputs) => inputs[0] ?? 0 });
  let summed = createState([
    base,
    plugin.of(count),
    counts.from(counter, (n) => n ?? 0),
    total.compute([counts], (ctx) => ctx.facet(counts).reduce((a, b) => a + b, 0)),
  ]);
  expect(total.get(summed)).toBe(0);
  summed = summed.apply(summed.tr.insertText("a", 1));
  expect(total.get(summed)).toBe(1);
  expect(() => createState([base, plugin.of(count), counts.from(counter, (n) => n ?? 0), plugin.compute([counts], () => [])])).toThrow(
    /can't follow a plugin's state/,
  );
});

test("one object given twice is one input; a number stays two", () => {
  const objects = Facet.define<object>({ name: "objects" });
  const numbers = Facet.define<number>({ name: "numbers" });
  const one = {};
  const state = createState([base, objects.of(one), objects.of(one), objects.of({}), numbers.of(1), numbers.of(1)]);
  expect(objects.get(state)).toHaveLength(2);
  expect(numbers.get(state)).toEqual([1, 1]);
});

test("a computed input follows a plugin's state and a facet", () => {
  const counter = new PluginKey<number>("counter");
  const count = new Plugin<number>({ key: counter, state: { init: () => 0, apply: (tr, n) => (tr.docChanged ? n + 1 : n) } });
  const step = Facet.define<number, number>({ name: "step", combine: (inputs) => inputs[0] ?? 1 });
  const total = Facet.define<number, number>({ name: "total", combine: (inputs) => inputs[0] ?? 0 });
  let state = createState([base, plugin.of(count), step.of(10), total.compute([step, counter], (ctx) => ctx.facet(step) * (ctx.plugin(counter) ?? 0))]);
  expect(total.get(state)).toBe(0);
  state = state.apply(state.tr.insertText("ab", 1));
  expect(total.get(state)).toBe(10);
  expect(() => createState([base, total.compute([step], (ctx) => ctx.plugin(counter) ?? 0)])).toThrow(/isn't among its dependencies/);
});

test("compare keeps a value a reconfiguration makes again the same", () => {
  const mode = Compartment.define("mode");
  const sameWords = (a: readonly string[], b: readonly string[]) => a.join() === b.join();
  const words = Facet.define<string, readonly string[]>({ name: "words", combine: (inputs) => [...inputs], compare: sameWords });
  const state = createState([base, words.of("a"), mode.of(words.of("b"))]);
  const before = words.get(state);
  expect(words.get(state.apply(StateEffect.add(state.tr, mode.reconfigure(words.of("b")))))).toBe(before);
  expect(words.get(state.apply(StateEffect.add(state.tr, mode.reconfigure(words.of("c")))))).toEqual(["a", "c"]);
});

const nodes = nodeSpecs.of({
  doc: { content: "block+" },
  paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

describe("compartment.reconfigure", () => {
  test("a changed facet rebuilds plugins that read it", () => {
    // a change to a facet a plugin read as it was made (ctx.facet) makes the plugin again once the state settles
    const limit = Facet.define<number, number>({ name: "limit", combine: (inputs) => inputs[0] ?? 0 });
    const slot = Compartment.define("slot");
    let seen = -1;
    // A plugin that reads the facet once, as it is made, the way ctx.facet invites.
    const reader = plugin.compute([limit], (ctx) => {
      const value = ctx.facet(limit);
      return new Plugin({ view: () => ((seen = value), {}) });
    });
    const state = createState([nodes, reader, slot.of(limit.of(1))]);
    const next = settle(state.apply(StateEffect.add(state.tr, slot.reconfigure(limit.of(2)))));
    expect(limit.get(next)).toBe(2);
    next.plugins.find((p) => p.spec.view)?.spec.view?.({} as never);
    expect(seen).toBe(2);
  });

  test("a nested compartment can itself be reconfigured", () => {
    // a compartment inside an extension reconfigured into another can itself be reconfigured
    const outer = Compartment.define("outer");
    const inner = Compartment.define("inner");
    const a = Facet.define<string, string>({ name: "a", combine: (inputs) => inputs[0] ?? "" });
    const b = Facet.define<string, string>({ name: "b", combine: (inputs) => inputs[0] ?? "" });
    let state = createState([nodes, outer.of(a.of("x"))]);
    const run = (effect: StateEffect<unknown>) => (state = settle(state.apply(StateEffect.add(state.tr, effect))));
    run(outer.reconfigure([a.of("y"), inner.of(b.of("1"))]));
    expect(b.get(state)).toBe("1");
    expect(inner.get(state)).toBeDefined();
    run(inner.reconfigure(b.of("2")));
    expect(b.get(state)).toBe("2");
  });
});

describe("sequence", () => {
  test("a normalizer's addToHistory: false stays its own", () => {
    // a normalizer's addToHistory: false on its appended transaction doesn't take the whole command out of undo
    // A normalizer, as the conventions ask one to be: local only, out of history.
    const normalizer = plugin.of(
      new Plugin({
        appendTransaction(trs, _old, state) {
          if (!trs.some((tr) => tr.docChanged)) return null;
          const last = state.doc.lastChild;
          if (last && last.content.size === 0) return null;
          return state.tr.insert(state.doc.content.size, state.schema.nodes.paragraph!.create()).setMeta("addToHistory", false);
        },
      }),
    );
    const state = stateOf([nodes, normalizer, plugin.of(history())], ({ doc, p }) => doc(p("a")));
    const type: Parameters<typeof Command.sequence>[0] = (s, dispatch) => {
      dispatch?.(s.tr.insertText("b", 2));
      return true;
    };
    let next = state;
    Command.sequence(type)(state, (tr: Transaction) => (next = state.apply(tr)));
    expect(next.doc.textContent).toBe("ab");
    // The typing is one undo step, as it would be dispatched on its own.
    expect(undoDepth(next)).toBe(1);
  });
});
