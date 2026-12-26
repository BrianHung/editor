import { createState } from "@editor-components/core";
import { blockDrop } from "@editor-components/extensions/drop-indicator";
import { Fragment, type Node, type Slice } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { pageExtension, START } from "./fuzz/page";

/** What `slice` holds at its open depth: the blocks a drop puts in. */
function blocksOf(slice: Slice): Fragment {
  let content = slice.content;
  for (let d = 0; d < slice.openStart; d++) content = content.firstChild?.content ?? Fragment.empty;
  return content;
}

// A to-do dragged above a heading landed as the first child of the item below it, before that
// item's own line: a drop could go before a line, where the list's schema lets any block go.
test("an item dropped anywhere leaves every item its line first", () => {
  // each item of a page is dragged by its handle to every place the drop line offers, and dropped
  const state = createState(pageExtension, { content: START });
  const items: { from: number; to: number }[] = [];
  state.doc.descendants((node, pos) => void (node.type.name === "list" && items.push({ from: pos, to: pos + node.nodeSize })));
  expect(items.length).toBeGreaterThan(5);
  let drops = 0;
  for (const { from, to } of items) {
    // What the handle drags: the item, open through what it is in.
    const dragged = state.doc.slice(from, to, true);
    for (let pos = 0; pos <= state.doc.content.size; pos++) {
      if (pos > from && pos < to) continue;
      const slice = blockDrop(state.doc, pos, dragged);
      if (!slice) continue;
      const tr = state.tr.insert(pos, blocksOf(slice));
      NodeSelection.create(state.doc, from).map(tr.doc, tr.mapping).replace(tr);
      const where = `item at ${from} dropped at ${pos}`;
      expect(() => tr.doc.check(), where).not.toThrow();
      tr.doc.descendants((node: Node) => {
        if (node.type.name === "list") expect(node.firstChild?.isTextblock, where).toBe(true);
      });
      drops++;
    }
  }
  expect(drops).toBeGreaterThan(100);
});
