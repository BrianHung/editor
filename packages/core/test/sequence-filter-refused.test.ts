import { Plugin } from "prosemirror-state";
import type { Command } from "prosemirror-state";
import { expect, test } from "vitest";
import { createState, defineNodes, definePlugin, sequence, union } from "../src";

const nodes = defineNodes({
  doc: { content: "block+" },
  paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

// A filter that refuses any transaction inserting "x" (a limit, a lock, a read-only range).
const noX = definePlugin(new Plugin({ filterTransaction: (tr) => !tr.docs.length || !tr.doc.textContent.includes("x") }));
const insert =
  (text: string): Command =>
  (state, dispatch) => (dispatch?.(state.tr.insertText(text, 1)), true);

// `sequence` documents "It applies only when every command does", and one undo step. When a filter
// refuses one command's transaction, `applyTransaction` hands back no transactions, so its steps are
// silently left out and the rest still go: core/src/transaction.ts:78-85.
test("sequence applies nothing when a filter refuses one of its commands", () => {
  let state = createState(union(nodes, noX), { content: "<p>ab</p>" });
  const ran = sequence(insert("x"), insert("y"))(state, (tr) => (state = state.apply(tr)));
  // Actual: true, and the document is "yab": half the sequence applied.
  expect(ran).toBe(false);
  expect(state.doc.textContent).toBe("ab");
});
