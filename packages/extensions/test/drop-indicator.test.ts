import { createState } from "@editor-components/core";
import { NodeSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { dropsAt } from "../src/drop-indicator";
import { pageSetup } from "./setup";

test("a numbered item dropped above a bulleted list stays numbered", () => {
  // dragging a numbered item by its handle to the line above a bulleted list drops it there as a numbered list, not into the bullets
  const state = createState(pageSetup(), { content: "<p></p><ul><li><p>a</p></li><li><p>b</p></li></ul><ol><li><p>one</p></li><li><p>two</p></li></ol>" });
  let ul = 0;
  let two = 0;
  state.doc.descendants((node, pos) => {
    if (node.type.name === "bullet_list") ul = pos;
    if (node.type.name === "list_item" && node.textContent === "two") two = pos;
  });
  // What the handle drags: the item with the list it is in, open, as a block selection's content.
  const slice = state.doc.slice(two, two + (state.doc.nodeAt(two)?.nodeSize ?? 0), true);
  expect(dropsAt(state.doc, ul, slice)).toBe(true);
  // As ProseMirror's drop of a move does it: out of where it was, then in where it is dropped.
  const tr = state.tr.setSelection(NodeSelection.create(state.doc, two)).deleteSelection();
  tr.replaceRange(tr.mapping.map(ul), tr.mapping.map(ul), slice);
  expect(tr.doc.toString()).toMatch(/^doc\(paragraph, ordered_list\(list_item\(paragraph\("two"\)\)\), bullet_list/);
});
