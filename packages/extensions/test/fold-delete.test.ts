import { defineBasicExtension } from "@editor-components/basic";
import { type Builder, stateOf, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { isFolded, toggleFoldAt } from "../src/toggle-list";

const extension = defineBasicExtension();
const b = tagged(extension) as unknown as Record<"doc" | "p" | "li" | "h1" | "toggle_list" | "toggle_heading", Builder>;
const { doc, p, li, h1 } = b;

test("deleting a folded toggle item doesn't fold the item that moves into its place", () => {
  let state = stateOf(extension, doc(b.toggle_list(li(p("A"), p("a body")), li(p("B"), p("b body")))));
  toggleFoldAt(1)(state, (tr) => (state = state.apply(tr)));
  expect(isFolded(state, 1)).toBe(true);
  const first = state.doc.child(0).child(0);
  state = state.apply(state.tr.delete(1, 1 + first.nodeSize));
  expect(state.doc.child(0).child(0).firstChild?.textContent).toBe("B");
  // B was never folded.
  expect(isFolded(state, 1)).toBe(false);
});

test("deleting a folded toggle heading doesn't fold the next one", () => {
  let state = stateOf(extension, doc(b.toggle_heading(h1("A"), p("a")), b.toggle_heading(h1("B"), p("b"))));
  toggleFoldAt(0)(state, (tr) => (state = state.apply(tr)));
  expect(isFolded(state, 0)).toBe(true);
  state = state.apply(state.tr.delete(0, state.doc.child(0).nodeSize));
  expect(state.doc.child(0).firstChild?.textContent).toBe("B");
  expect(isFolded(state, 0)).toBe(false);
});
