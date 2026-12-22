import { stateOf } from "@editor-components/test-utils";
import { Plugin } from "prosemirror-state";
import { expect, test } from "vitest";
import { Command, nodeSpecs, plugin, union } from "../src";

const nodes = nodeSpecs.of({
  doc: { content: "block+" },
  paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

// A filter that refuses any transaction inserting "x" (a limit, a lock, a read-only range).
const noX = plugin.of(new Plugin({ filterTransaction: (tr) => !tr.docs.length || !tr.doc.textContent.includes("x") }));
const insert =
  (text: string): Command =>
  (state, dispatch) => (dispatch?.(state.tr.insertText(text, 1)), true);

// `sequence` applies only when every command does: a filter refusing one command's transaction
// refuses the whole sequence, rather than leaving that command's steps out.
test("sequence applies nothing when a filter refuses", () => {
  let state = stateOf(union(nodes, noX), ({ doc, p }) => doc(p("ab")));
  const ran = Command.sequence(insert("x"), insert("y"))(state, (tr) => (state = state.apply(tr)));
  expect(ran).toBe(false);
  expect(state.doc.textContent).toBe("ab");
});
