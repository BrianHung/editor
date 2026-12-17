import { history, undoDepth } from "prosemirror-history";
import { Plugin, type Transaction } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { createState, defineCompartment, defineFacet, defineNodes, definePlugin, facetValue, sequence, union } from "../src";

const nodes = defineNodes({
  doc: { content: "block+" },
  paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

describe("compartment.swap", () => {
  test("a swap that changes a facet a plugin read as it was made (ctx.facet) is refused, not silently stale", () => {
    const limit = defineFacet<number, number>({ combine: (inputs) => inputs[0] ?? 0 });
    const slot = defineCompartment();
    let seen = -1;
    // A plugin that reads the facet once, as it is made, the way ctx.facet invites.
    const reader = definePlugin((ctx) => {
      const value = ctx.facet(limit);
      return new Plugin({ view: () => ((seen = value), {}) });
    });
    const state = createState(union(nodes, reader, slot.of(limit.of(1))));
    let next = state;
    // Either the swap throws (it changes what a plugin was made from), or the plugin is made again.
    let threw = false;
    try {
      slot.swap(limit.of(2))(state, (tr) => (next = state.apply(tr)));
    } catch {
      threw = true;
    }
    if (!threw) {
      // The facet now reads 2, but the plugin that read it as it was made still holds 1.
      expect(facetValue(next, limit)).toBe(2);
      const plugin = next.plugins.find((p) => p.spec.view);
      plugin?.spec.view?.({} as never);
      expect(seen).toBe(2);
    }
  });

  test("a compartment inside an extension swapped into another can itself be swapped", () => {
    const outer = defineCompartment();
    const inner = defineCompartment();
    const a = defineFacet<string, string>({ combine: (inputs) => inputs[0] ?? "" });
    const b = defineFacet<string, string>({ combine: (inputs) => inputs[0] ?? "" });
    let state = createState(union(nodes, outer.of(a.of("x"))));
    outer.swap(union(a.of("y"), inner.of(b.of("1"))))(state, (tr) => (state = state.apply(tr)));
    expect(facetValue(state, b)).toBe("1");
    // `get` walks the tree as made, not what the swap put in `outer`, so it never finds `inner`.
    expect(inner.get(state)).toBeDefined();
    expect(inner.swap(b.of("2"))(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(facetValue(state, b)).toBe("2");
  });
});

describe("sequence", () => {
  test("a normalizer's addToHistory: false on its appended transaction doesn't take the whole command out of undo", () => {
    // A normalizer, as the conventions ask one to be: local only, out of history.
    const normalizer = definePlugin(
      new Plugin({
        appendTransaction(trs, _old, state) {
          if (!trs.some((tr) => tr.docChanged)) return null;
          const last = state.doc.lastChild;
          if (last && last.content.size === 0) return null;
          return state.tr.insert(state.doc.content.size, state.schema.nodes.paragraph!.create()).setMeta("addToHistory", false);
        },
      }),
    );
    const state = createState(union(nodes, normalizer, definePlugin(history())), { content: "<p>a</p>" });
    const type: Parameters<typeof sequence>[0] = (s, dispatch) => {
      dispatch?.(s.tr.insertText("b", 2));
      return true;
    };
    let next = state;
    sequence(type)(state, (tr: Transaction) => (next = state.apply(tr)));
    expect(next.doc.textContent).toBe("ab");
    // The typing is one undo step, as it would be dispatched on its own.
    expect(undoDepth(next)).toBe(1);
  });
});
