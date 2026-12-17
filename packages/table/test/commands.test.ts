import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { clearTableLine, table, deleteTableLine, duplicateTableLine, insertTableLine, resizeTable, selectTableLine, toggleTableHeader } from "../src";

const extension = union(basicSetup(), table());
const builders = tagged(extension);
const { doc, p } = builders;
/** A builder the extension's schema has, by name. */
const node = (name: string): Builder => {
  const builder = (builders as unknown as Partial<Record<string, Builder>>)[name];
  if (!builder) throw new Error(`No ${name} in the schema`);
  return builder;
};
const tableValue = node("table");
const tr = node("table_row");
const td = node("table_cell");
const th = node("table_header");
// A cell holds inline content.
const c = (text: string) => (text ? td(text) : td());
const h = (text: string) => (text ? th(text) : th());
/** A table of one row per array, a cell per string, and a paragraph after it. */
const grid = (...rows: string[][]) => doc(tableValue(...rows.map((row) => tr(...row.map(c)))), p());

describe("insertTableLine, duplicateTableLine, clearTableLine and deleteTableLine", () => {
  test("inserts a row after", () =>
    apply(extension, grid(["a", "b"], ["c", "d"]), insertTableLine(0, { axis: "row", index: 0 }, "after"), grid(["a", "b"], ["", ""], ["c", "d"])));

  test("inserts a column before", () =>
    apply(extension, grid(["a", "b"], ["c", "d"]), insertTableLine(0, { axis: "column", index: 1 }, "before"), grid(["a", "", "b"], ["c", "", "d"])));

  test("duplicates a row", () =>
    apply(extension, grid(["a", "b"], ["c", "d"]), duplicateTableLine(0, { axis: "row", index: 0 }), grid(["a", "b"], ["a", "b"], ["c", "d"])));

  test("clears a column", () => apply(extension, grid(["a", "b"], ["c", "d"]), clearTableLine(0, { axis: "column", index: 0 }), grid(["", "b"], ["", "d"])));

  test("deletes a row", () => apply(extension, grid(["a", "b"], ["c", "d"]), deleteTableLine(0, { axis: "row", index: 1 }), grid(["a", "b"])));

  test("won't delete the only column", () => apply(extension, grid(["a"], ["b"]), deleteTableLine(0, { axis: "column", index: 0 }), null));

  test("inserts nothing above a header row", () =>
    apply(extension, doc(tableValue(tr(h("a")), tr(c("b"))), p()), insertTableLine(0, { axis: "row", index: 0 }, "before"), null));
});

describe("resizeTable", () => {
  test("adds rows and columns at the end", () => apply(extension, grid(["a"]), resizeTable(0, { row: 1, column: 1 }), grid(["a", ""], ["", ""])));

  test("removes only empty lines from the end", () => apply(extension, grid(["a", ""], ["", ""]), resizeTable(0, { row: -5, column: -5 }), grid(["a"])));

  test("fails when there is nothing it may remove", () => apply(extension, grid(["a", "b"]), resizeTable(0, { column: -1 }), null));
});

describe("toggleTableHeader", () => {
  test("makes the first row header cells", () =>
    apply(extension, grid(["a", "b"], ["c", "d"]), toggleTableHeader(0, "row"), doc(tableValue(tr(h("a"), h("b")), tr(c("c"), c("d"))), p())));

  test("turning the column off keeps the corner while the row is a header", () =>
    apply(
      extension,
      doc(tableValue(tr(h("a"), h("b")), tr(h("c"), c("d"))), p()),
      toggleTableHeader(0, "column"),
      doc(tableValue(tr(h("a"), h("b")), tr(c("c"), c("d"))), p()),
    ));
});

describe("table line commands under merged cells", () => {
  test("clears only the column a rowspan starts in", () =>
    apply(
      extension,
      doc(tableValue(tr(td({ rowspan: 2 }, "a"), td("b")), tr(td("c"))), p()),
      clearTableLine(0, { axis: "column", index: 0 }),
      doc(tableValue(tr(td({ rowspan: 2 }), td("b")), tr(td("c"))), p()),
    ));

  test("deletes the column a rowspan starts in", () =>
    apply(
      extension,
      doc(tableValue(tr(td({ rowspan: 2 }, "a"), td("b")), tr(td("c"))), p()),
      deleteTableLine(0, { axis: "column", index: 0 }),
      doc(tableValue(tr(td("b")), tr(td("c"))), p()),
    ));

  // The line takes in the merged cell's whole span, as prosemirror-tables' `rowSelection` does.
  test("clears a row and the merged cell reaching into it, not the rows that cell spans", () =>
    apply(
      extension,
      doc(tableValue(tr(td("a"), td({ rowspan: 2 }, "b")), tr(td("c"))), p("z")),
      clearTableLine(0, { axis: "row", index: 1 }),
      doc(tableValue(tr(td("a"), td({ rowspan: 2 })), tr(td())), p("z")),
    ));

  test("selects a row whose last column a rowspan covers", () =>
    apply(
      extension,
      doc(tableValue(tr(td("a"), td({ rowspan: 2 }, "b")), tr(td("c"))), p()),
      selectTableLine(0, { axis: "row", index: 1 }),
      doc(tableValue(tr(td("a"), td({ rowspan: 2 }, "b")), tr(td("c"))), p()),
    ));
});
