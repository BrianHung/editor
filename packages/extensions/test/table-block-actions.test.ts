import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { table } from "@editor-components/table";
import { setup, tagged } from "@editor-components/test-utils";
import { NodeSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { blockActions } from "../src/block-actions";

let ed: ReturnType<typeof setup> | undefined;
afterEach(() => ed?.destroy());

// A selected table (the block handle's NodeSelection) is a block: it moves, duplicates and deletes
// with the block actions, though its rows and cells don't.
test("a selected table is a block that moves and duplicates", () => {
  const extension = union(basicSetup(), table(), blockActions());
  const { doc, p, table: tableNode, table_row, table_cell } = tagged<"table" | "table_row" | "table_cell">(extension);
  ed = setup(extension, doc(tableNode(table_row(table_cell(p("a")))), p("B")));
  const { view, run } = ed;
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
  expect(blockActions.rangeOf(view.state)).not.toBeNull();
  expect(run(blockActions.moveDown)).toBe(true);
  expect(view.state.doc.child(0).textContent).toBe("B");
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, view.state.doc.child(0).nodeSize)));
  expect(run(blockActions.duplicate)).toBe(true);
  expect(view.state.doc.childCount).toBe(3);
});
