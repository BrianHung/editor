import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { defineTable } from "@editor-components/table";
import { setup } from "@editor-components/test-utils";
import { NodeSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { blockRangeOf, defineBlockActions, duplicateBlock, moveBlockDown } from "../src/block-actions";

let ed: ReturnType<typeof setup> | undefined;
afterEach(() => ed?.destroy());

// `isFixed` (block-actions/index.ts:31) means a table's rows and cells, but tests `tableRole != null`,
// which the table itself has ("table"). So a selected table (the block handle's NodeSelection) is
// no block: it can't be moved, duplicated or deleted with the block actions.
test("a selected table is a block that moves and duplicates", () => {
  ed = setup(union(defineBasicExtension(), defineTable(), defineBlockActions()), "<table><tr><td>a</td></tr></table><p>B</p>");
  const { view, run } = ed;
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
  // Actual: null.
  expect(blockRangeOf(view.state)).not.toBeNull();
  expect(run(moveBlockDown)).toBe(true);
  expect(view.state.doc.child(0).textContent).toBe("B");
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, view.state.doc.child(0).nodeSize)));
  expect(run(duplicateBlock)).toBe(true);
  expect(view.state.doc.childCount).toBe(3);
});
