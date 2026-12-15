import { defineBasicExtension } from "@editor-components/basic";
import { createState, defineNodes, Priority, union, withPriority } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineColumns, insertColumns } from "../src";

// A page's title, as `definePageTitle` makes it: `doc` holds `title block+`.
const titled = union(
  defineBasicExtension(),
  defineColumns(),
  withPriority(defineNodes({ doc: { content: "title block+" } }), Priority.high),
  defineNodes({ title: { content: "text*", marks: "", toDOM: () => ["h1", 0] } }),
);

// insertTable and insertTableOfContents both go in after the title the cursor is in.
test("insertColumns with the cursor in a page's title puts the row after the title", () => {
  let state = createState(titled, { content: { type: "doc", content: [{ type: "title", content: [{ type: "text", text: "Plan" }] }, { type: "paragraph" }] } });
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3)));
  const ran = insertColumns(2)(state, (tr) => (state = state.apply(tr)));
  expect(ran).toBe(true);
  expect(state.doc.child(1).type.name).toBe("column_list");
});
