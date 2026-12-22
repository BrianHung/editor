import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { BlockSelection, blockSelection } from "@editor-components/block-selection";
import { blockActions } from "@editor-components/extensions/block-actions";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { columns } from "../src";

// The README says a column whose last block moves out goes, and a row of one column gives way to its
// blocks. Deleting that block (the block menu's Delete, `blockActions.remove`; a block selection's Backspace
// goes the same way) leaves the column standing, empty, instead: `tr.delete` refills the isolating
// column with an empty paragraph, so `repairRows` never sees a row of one column.
test("deleting a column's only block removes the column", () => {
  // deleting a column's only block takes the column, and the row of one column left gives way
  const ed = setup(
    union(basicSetup(), columns()),
    `<div data-node="column_list"><div data-node="column"><p>a</p></div><div data-node="column"><p>b</p></div></div><p>c</p>`,
  );
  let a = -1;
  ed.view.state.doc.descendants((n, pos) => {
    if (n.isText && n.text === "a") a = pos;
  });
  ed.view.dispatch(ed.view.state.tr.setSelection(TextSelection.create(ed.view.state.doc, a)));
  expect(ed.run(blockActions.remove)).toBe(true);
  expect(ed.doc()).toBe('doc(paragraph("b"), paragraph("c"))');
  ed.destroy();
});

test("Backspace on a column's only selected block removes it", () => {
  const ed = setup(
    union(basicSetup(), columns(), blockSelection()),
    `<div data-node="column_list"><div data-node="column"><p>a</p></div><div data-node="column"><p>b</p></div></div><p>c</p>`,
  );
  // The row at 0, the first column at 1, its paragraph "a" from 2 to 5.
  ed.view.dispatch(ed.view.state.tr.setSelection(BlockSelection.create(ed.view.state.doc, 2)));
  ed.press("Backspace");
  expect(ed.doc()).toBe('doc(paragraph("b"), paragraph("c"))');
  ed.destroy();
});
