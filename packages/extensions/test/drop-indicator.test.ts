import { createState } from "@editor-components/core";
import { expect, test } from "vitest";
import { blockDrop, nestAt } from "../src/drop-indicator";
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

test("a drop nests in an item or a quote, never in a list", () => {
  // the line indents a step per block the drop nests in, and that block is the one marked for a look
  const state = createState(pageSetup(), { content: "<p>top</p><ul><li><p>a</p><blockquote><p>q</p></blockquote></li></ul>" });
  let item = 0;
  let quote = 0;
  state.doc.descendants((node, pos) => {
    if (node.type.name === "list_item") item = pos;
    if (node.type.name === "blockquote") quote = pos;
  });
  expect(nestAt(state.doc, 0)).toBeNull();
  // Between the list's items: not nested.
  expect(nestAt(state.doc, item)).toBeNull();
  // After the item's paragraph, inside it.
  expect(nestAt(state.doc, item + 4)).toEqual({ pos: item, depth: 1 });
  expect(nestAt(state.doc, quote + 1)).toEqual({ pos: quote, depth: 2 });
});
