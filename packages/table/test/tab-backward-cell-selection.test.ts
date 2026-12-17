import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { type Builder, setup, tagged } from "@editor-components/test-utils";
import { CellSelection } from "prosemirror-tables";
import { expect, test } from "vitest";
import { table } from "../src";

const extension = union(basicSetup(), table());
const {
  doc,
  p,
  table: tableValue,
  table_row: tr,
  table_cell: td,
} = tagged<"table" | "table_row" | "table_cell">(extension) as unknown as Record<"doc" | "p" | "table" | "table_row" | "table_cell", Builder>;

// Tab in the table's last cell adds a row and moves into its first cell. With cells selected up to
// the last one, the cursor goes after the cell Tab moves from (`selectionCell`, the later of the two
// ends), whichever end the head is.
test.each([
  [10, 13],
  [13, 10],
])("Tab with the last row cell-selected (anchor %i, head %i) goes into the added row", (anchor, head) => {
  const ed = setup(extension, doc(tableValue(tr(td("a"), td("b")), tr(td("c"), td("d"))), p()));
  const { doc: d } = ed.view.state;
  ed.view.dispatch(ed.view.state.tr.setSelection(new CellSelection(d.resolve(anchor), d.resolve(head))));
  expect(ed.press("Tab")).toBe(true);
  expect(ed.view.state.doc.child(0).childCount).toBe(3);
  // The cursor is in the table's third row, the one added.
  expect(ed.view.state.selection.$head.index(1)).toBe(2);
  ed.destroy();
});
