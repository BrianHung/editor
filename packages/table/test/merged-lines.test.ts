import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { test } from "vitest";
import { clearTableLine, table, insertTableLine } from "../src";

const extension = union(basicSetup(), table());
const {
  doc,
  p,
  table: tableValue,
  table_row: tr,
  table_cell: td,
  table_header: th,
} = tagged<"table" | "table_row" | "table_cell" | "table_header">(extension) as unknown as Record<
  "doc" | "p" | "table" | "table_row" | "table_cell" | "table_header",
  Builder
>;

test("clearing a row leaves the cells of the next row a rowspan reaches", () =>
  apply(
    extension,
    doc(tableValue(tr(td({ rowspan: 2 }, "a"), td("b")), tr(td("c"))), p()),
    clearTableLine(0, { axis: "row", index: 0 }),
    doc(tableValue(tr(td({ rowspan: 2 }), td()), tr(td("c"))), p()),
  ));

test("nothing goes in before a header row, even from a row merged into it", () =>
  apply(extension, doc(tableValue(tr(th({ rowspan: 2 }, "a"), th("b")), tr(td("c"))), p()), insertTableLine(0, { axis: "row", index: 1 }, "before"), null));
