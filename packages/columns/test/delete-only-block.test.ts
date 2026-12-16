import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { BlockSelection, defineBlockSelection } from "@editor-components/block-selection";
import { deleteBlock } from "@editor-components/extensions/block-actions";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineColumns } from "../src";

// The README says a column whose last block moves out goes, and a row of one column gives way to its
// blocks. Deleting that block (the block menu's Delete, `deleteBlock`; a block selection's Backspace
// goes the same way) leaves the column standing, empty, instead: `tr.delete` refills the isolating
// column with an empty paragraph, so `repairRows` never sees a row of one column.
test("deleting a column's only block takes the column, and the row of one column left gives way", () => {
  const ed = setup(
    union(defineBasicExtension(), defineColumns()),
    `<div data-node="column_list"><div data-node="column"><p>a</p></div><div data-node="column"><p>b</p></div></div><p>c</p>`,
  );
  let a = -1;
  ed.view.state.doc.descendants((n, pos) => {
    if (n.isText && n.text === "a") a = pos;
  });
  ed.view.dispatch(ed.view.state.tr.setSelection(TextSelection.create(ed.view.state.doc, a)));
  expect(ed.run(deleteBlock)).toBe(true);
  expect(ed.doc()).toBe('doc(paragraph("b"), paragraph("c"))');
  ed.destroy();
});

test("Backspace on a block selection of a column's only block takes the column too", () => {
  const ed = setup(
    union(defineBasicExtension(), defineColumns(), defineBlockSelection()),
    `<div data-node="column_list"><div data-node="column"><p>a</p></div><div data-node="column"><p>b</p></div></div><p>c</p>`,
  );
  // The row at 0, the first column at 1, its paragraph "a" from 2 to 5.
  ed.view.dispatch(ed.view.state.tr.setSelection(BlockSelection.create(ed.view.state.doc, 2)));
  ed.press("Backspace");
  expect(ed.doc()).toBe('doc(paragraph("b"), paragraph("c"))');
  ed.destroy();
});
