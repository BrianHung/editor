import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineMentions, unmentionBackward } from "../src";

test("unmentionBackward keeps the mention's own marks on the text it becomes", () => {
  const start = createState(union(defineBasicExtension(), defineMentions()));
  const { schema } = start;
  const strong = schema.marks.strong!.create();
  const mention = schema.nodes.mention!.create({ id: "ada", label: "Ada" }, null, [strong]);
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("hi "), mention])]);
  let state = start.apply(start.tr.replaceWith(0, start.doc.content.size, doc.content));
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 5)));
  unmentionBackward(state, (tr) => (state = state.apply(tr)));
  const para = state.doc.firstChild!;
  expect(para.textContent).toBe("hi @Ad");
  // The "@Ad" that was a bold mention is still bold.
  expect(para.lastChild?.text).toBe("@Ad");
  expect(para.lastChild?.marks.map((m) => m.type.name)).toEqual(["strong"]);
});
