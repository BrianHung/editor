import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { type Builder, setup, tagged } from "@editor-components/test-utils";
import { undo } from "@editor-components/core";
import { expect, test } from "vitest";
import { table, toggleTableHeader } from "../src";

const extension = union(basicSetup(), table());
const {
  doc,
  p,
  table: tableNode,
  table_row: tr,
  table_cell: td,
} = tagged<"table" | "table_row" | "table_cell">(extension) as unknown as Record<"doc" | "p" | "table" | "table_row" | "table_cell", Builder>;

// Every table command (insert, duplicate, clear, delete, move, resize, the header) is its own undo
// step: right after typing in the header row, ⌘Z takes back the header and leaves the typing.
test("toggleTableHeader is its own undo step, apart from typing just before it", () => {
  const ed = setup(extension, doc(tableNode(tr(td("a"), td("b")), tr(td("c"), td("d"))), p()));
  ed.select(4);
  ed.type("x");
  ed.run(toggleTableHeader(0, "row"));
  expect(ed.view.state.doc.firstChild!.firstChild!.firstChild!.type.name).toBe("table_header");
  ed.run(undo);
  // The header is undone; the typed "x" stays.
  expect(ed.view.state.doc.firstChild!.firstChild!.firstChild!.type.name).toBe("table_cell");
  expect(ed.view.state.doc.firstChild!.textContent).toBe("axbcd");
  ed.destroy();
});
