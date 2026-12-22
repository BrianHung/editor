import { basicSetup } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { mentions } from "../src";

test("mentions.unmentionBackward never splits a surrogate pair", () => {
  // mentions.unmentionBackward takes off the last character, not half of an emoji's surrogate pair
  const start = createState(union(basicSetup(), mentions()));
  const { schema } = start;
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.nodes.mention!.create({ id: "g", kind: "group", label: "Party 🎉" })])]);
  let state = start.apply(start.tr.replaceWith(0, start.doc.content.size, doc.content));
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 2)));
  mentions.unmentionBackward(state, (tr) => (state = state.apply(tr)));
  const text = state.doc.textContent;
  // No lone high surrogate left behind.
  expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(text)).toBe(false);
  expect(text).toBe("@Party ");
});
