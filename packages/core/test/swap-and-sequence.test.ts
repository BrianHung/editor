import { stateOf } from "@editor-components/test-utils";
import { history, undoDepth } from "prosemirror-history";
import { Plugin, type Transaction } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { Command, Compartment, createState, Facet, nodeSpecs, plugin, union, StateEffect } from "../src";
import { settle } from "../src/binding";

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
    const state = createState(union(nodes, reader, slot.of(limit.of(1))));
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
    let state = createState(union(nodes, outer.of(a.of("x"))));
    const run = (effect: StateEffect<unknown>) => (state = settle(state.apply(StateEffect.add(state.tr, effect))));
    run(outer.reconfigure(union(a.of("y"), inner.of(b.of("1")))));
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
    const state = stateOf(union(nodes, normalizer, plugin.of(history())), ({ doc, p }) => doc(p("a")));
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
