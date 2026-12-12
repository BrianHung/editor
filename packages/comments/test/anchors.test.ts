import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { stateOf, type Tagged, tagged } from "@editor-components/test-utils";
import type { EditorState, Transaction } from "prosemirror-state";
import { expect, test } from "vitest";
import { addComment, commentsOf, defineComments } from "../src";

const extension = union(defineBasicExtension(), defineComments());
const { doc, p } = tagged(extension);

/** `doc` with a comment on its `<a>`–`<b>` text, after `edit`: where the comment is, against the tags of `result`. */
function anchored(start: Tagged, edit: (state: EditorState) => Transaction, result: Tagged) {
  let state = stateOf(extension, start);
  addComment("c")(state, (tr) => (state = state.apply(tr)));
  state = state.apply(edit(state));
  expect(state.doc.eq(result)).toBe(true);
  const [comment] = commentsOf(state).comments;
  expect(comment && { from: comment.from, to: comment.to }).toEqual({ from: result.tag.a, to: result.tag.b });
}

test("typing at either edge of a comment goes outside it", () => {
  const start = doc(p("hello <a>world<b>"));
  anchored(start, (state) => state.tr.insertText("_", start.tag.a), doc(p("hello _<a>world<b>")));
  anchored(start, (state) => state.tr.insertText("!", start.tag.b), doc(p("hello <a>world<b>!")));
});

test("typing inside a comment, or before it, keeps it on its text", () => {
  const start = doc(p("hello <a>world<b>"));
  anchored(start, (state) => state.tr.insertText("o", (start.tag.a ?? 0) + 2), doc(p("hello <a>woorld<b>")));
  anchored(start, (state) => state.tr.insertText(">> ", 1), doc(p(">> hello <a>world<b>")));
});
