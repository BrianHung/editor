import { defineBasicExtension } from "@editor-components/basic";
import { defineNodes, union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { defineColumns, insertColumns, placeBeside, setColumnWidths, wrapInColumns } from "../src";

const extension = union(defineBasicExtension(), defineColumns());
const builders = tagged(extension);
const { doc, p, quote } = builders;
const need = (name: string): Builder => {
  const builder = (builders as unknown as Record<string, Builder | undefined>)[name];
  if (!builder) throw new Error(`No ${name} in the schema`);
  return builder;
};
const row = need("column_list");
const column = need("column");

describe("insertColumns", () => {
  test("takes an empty line's place, the cursor in the first column", () =>
    apply(extension, doc(p("Intro"), p("<a>")), insertColumns(2), doc(p("Intro"), row(column(p("<a>")), column(p())))));

  test("goes after the block the cursor is in", () =>
    apply(extension, doc(p("In<a>tro")), insertColumns(3), doc(p("Intro"), row(column(p("<a>")), column(p()), column(p())))));

  test("fails for fewer than two", () => apply(extension, doc(p("<a>")), insertColumns(1), null));
});

describe("wrapInColumns", () => {
  test("puts the blocks the selection is in in the first column, keeping the selection on its text", () =>
    apply(extension, doc(p("o<a>ne"), p("tw<b>o"), p("three")), wrapInColumns(2), doc(row(column(p("o<a>ne"), p("tw<b>o")), column(p())), p("three"))));

  test("fails inside columns", () => apply(extension, doc(row(column(p("o<a>ne")), column(p()))), wrapInColumns(2), null));

  test("fails over blocks holding a row, as columns never nest", () =>
    apply(extension, doc(p("<a>a"), row(column(p("x")), column(p("y"))), p("b<b>")), wrapInColumns(2), null));
});

describe("setColumnWidths", () => {
  test("scales the shares to sum to 1", () =>
    apply(
      extension,
      doc(row(column(p("A")), column(p("B")))),
      setColumnWidths([1, 3], 0),
      doc(row(column({ width: 0.25 }, p("A")), column({ width: 0.75 }, p("B")))),
    ));

  test("without a position, sets the row the cursor is in", () =>
    apply(
      extension,
      doc(p("x"), row(column(p("A<a>")), column(p("B")))),
      setColumnWidths([1, 3]),
      doc(p("x"), row(column({ width: 0.25 }, p("A<a>")), column({ width: 0.75 }, p("B")))),
    ));

  test("fails when the columns have those shares already", () =>
    apply(extension, doc(row(column({ width: 0.25 }, p("A")), column({ width: 0.75 }, p("B")))), setColumnWidths([1, 3], 0), null));

  test("fails for another number of columns, or no row", () => {
    apply(extension, doc(row(column(p("A")), column(p("B")))), setColumnWidths([1, 1, 1], 0), null);
    apply(extension, doc(p("A")), setColumnWidths([1, 1], 0), null);
    apply(extension, doc(p("<a>A")), setColumnWidths([1, 1]), null);
  });
});

describe("placeBeside", () => {
  const move = (from: number, to: number, target: number, side: "left" | "right") => placeBeside({ from, to, target, side });

  test("a block beside another makes a row", () =>
    apply(extension, doc(p("A"), p("B"), p("C")), move(3, 6, 0, "right"), doc(row(column(p("A")), column(p("B"))), p("C"))));

  test("a block beside a column is a new column", () =>
    apply(extension, doc(row(column(p("A")), column(p("B"))), p("C")), move(12, 15, 1, "left"), doc(row(column(p("C")), column(p("A")), column(p("B"))))));

  test("fails beside itself, or beside a block that holds it", () => {
    apply(extension, doc(p("A"), p("B")), move(0, 3, 0, "right"), null);
    apply(extension, doc(quote(p("A")), p("B")), move(1, 4, 0, "right"), null);
  });

  test("fails beside a block whose parent can't hold a row in its place, as a captioned code block's figure", () => {
    // A figure of one line, as a code figure is of its code and caption.
    const framed = union(extension, defineNodes({ frame: { group: "block", content: "paragraph" } }));
    const { doc, p, frame } = tagged(framed) as unknown as Record<string, Builder>;
    if (!doc || !p || !frame) throw new Error("No frame in the schema");
    apply(framed, doc(frame(p("A")), p("B")), move(4, 7, 1, "right"), null);
  });
});
