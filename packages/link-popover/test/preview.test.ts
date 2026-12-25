import { expect, test } from "vitest";
import { type Action, type PreviewState, reduce, SELECTION } from "../src/internal";
import type { LinkPreviewTarget } from "../src";

const target = (href: string): LinkPreviewTarget => ({ kind: "link", href, text: "one", from: 1, to: 4 });
const run = (...actions: Action[]) =>
  actions.reduce<PreviewState>((state, action) => reduce(state, action), { shown: null, resting: null, leaving: false, selected: "" });

test("a card opens after resting; Escape closes it", () => {
  // the pointer rests, the timer opens it; onto another link while it shows switches without the wait
  const one = document.createElement("a");
  const two = document.createElement("a");
  const resting = run({ type: "over", preview: { source: one, target: target("https://one.example") } });
  expect(resting.shown).toBeNull();
  const shown = reduce(resting, { type: "open" });
  expect(shown.shown?.source).toBe(one);
  const switched = reduce(shown, { type: "over", preview: { source: two, target: target("https://two.example") } });
  expect(switched.shown?.source).toBe(two);
  expect(reduce(switched, { type: "key", escape: true }).shown).toBeNull();
  // a card the selection opened stays through any other key, and leaves with the selection
  const selected = reduce(reduce(run({ type: "select", target: target("https://one.example") }), { type: "open" }), { type: "key", escape: false });
  expect(selected.shown?.source).toBe(SELECTION);
  expect(reduce(selected, { type: "select", target: null }).shown).toBeNull();
});
