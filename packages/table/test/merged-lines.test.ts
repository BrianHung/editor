import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { test } from "vitest";
import { actOnTableLine } from "#internal";
import { defineTable } from "../src";

const extension = union(defineBasicExtension(), defineTable());
const {
  doc,
  p,
  table,
  table_row: tr,
  table_cell: td,
  table_header: th,
} = tagged(extension) as unknown as Record<"doc" | "p" | "table" | "table_row" | "table_cell" | "table_header", Builder>;

test("clearing a row leaves the cells of the next row a rowspan reaches", () =>
  apply(
    extension,
    doc(table(tr(td({ rowspan: 2 }, "a"), td("b")), tr(td("c"))), p()),
    actOnTableLine(0, { axis: "row", index: 0 }, "clear"),
    doc(table(tr(td({ rowspan: 2 }), td()), tr(td("c"))), p()),
  ));

test("nothing goes in before a header row, even from a row merged into it", () =>
  apply(extension, doc(table(tr(th({ rowspan: 2 }, "a"), th("b")), tr(td("c"))), p()), actOnTableLine(0, { axis: "row", index: 1 }, "before"), null));
