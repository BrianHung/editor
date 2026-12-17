import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { type Builder, stateOf, tagged } from "@editor-components/test-utils";
import type { EditorState } from "prosemirror-state";
import { CellSelection } from "prosemirror-tables";
import { expect, test } from "vitest";
import { table, insertTableLine } from "../src";

const extension = union(basicSetup(), table());
const {
  doc,
  p,
  table: tableValue,
  table_row: tr,
  table_cell: td,
} = tagged<"table" | "table_row" | "table_cell">(extension) as unknown as Record<"doc" | "p" | "table" | "table_row" | "table_cell", Builder>;

/** The text of each selected cell, or null when cells aren't selected. */
const selectedCells = (state: EditorState) => {
  if (!(state.selection instanceof CellSelection)) return null;
  const out: string[] = [];
  state.selection.forEachCell((cell) => out.push(cell.textContent));
  return out;
};

// insertTableLine's contract: "as one undo step, with the new line selected".
test.each([
  ["after", { axis: "row", index: 0 }],
  ["before", { axis: "row", index: 1 }],
  ["after", { axis: "column", index: 0 }],
] as const)("insertTableLine %s %o selects the new, empty line", (side, line) => {
  let state = stateOf(extension, doc(tableValue(tr(td("a"), td("b")), tr(td("c"), td("d"))), p()));
  insertTableLine(0, line, side)(state, (t) => (state = state.apply(t)));
  expect(selectedCells(state)).toEqual(["", ""]);
});
