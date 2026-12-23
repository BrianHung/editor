import { createState } from "@editor-components/core";
import { expect, test } from "vitest";
import { blockDrop } from "../src/drop-indicator";
import { pageSetup } from "./setup";

test("a dragged item joins a list among items, else keeps its own", () => {
  // the drop line and the drop read one decision: a dragged item joins a list between its items, and keeps its own list outside one
  const state = createState(pageSetup(), { content: "<p></p><ul><li><p>a</p></li><li><p>b</p></li></ul><ol><li><p>one</p></li><li><p>two</p></li></ol>" });
  let ul = 0;
  let two = 0;
  state.doc.descendants((node, pos) => {
    if (node.type.name === "bullet_list") ul = pos;
    if (node.type.name === "list_item" && node.textContent === "two") two = pos;
  });
  // What the handle drags: the selected item, open through the list it is in.
  const dragged = state.doc.slice(two, two + state.doc.nodeAt(two)!.nodeSize, true);
  expect(blockDrop(state.doc, ul + 1, dragged)).toBe(dragged);
  expect(blockDrop(state.doc, ul, dragged)?.content.toString()).toBe('<ordered_list(list_item(paragraph("two")))>');
  expect(blockDrop(state.doc, ul + 2, dragged)).toBeNull();
});
