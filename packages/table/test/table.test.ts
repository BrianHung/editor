import { type Extension, createState, defineNodes, Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { closeHistory } from "prosemirror-history";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { CellSelection } from "prosemirror-tables";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { appendTableLine, defineTable, dragLineCount, exitTable, insertTable, resizeTable, selectTableLine, tableLineAction } from "../src";

let view: EditorView | undefined;
afterEach(() => view?.destroy());

function setup(extension: Extension, content?: string) {
  view = new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  const v = view;
  const press = (combo: string) => {
    const parts = combo.split("-");
    const key = parts.pop()!;
    const event = new KeyboardEvent("keydown", { key, ctrlKey: parts.includes("Mod"), shiftKey: parts.includes("Shift"), cancelable: true });
    return !!v.someProp("handleKeyDown", (f) => f(v, event));
  };
  const type = (text: string) => v.dispatch(v.state.tr.insertText(text));
  return { view: v, press, type, doc: () => v.state.doc.toString() };
}

// After the basic set, as an app adds it: the table's keys still come before the lists' Tab.
const page = (content?: string) => setup(union(defineBasicExtension(), defineTable()), content);

test("Tab in a table's last cell adds a row and moves into it", () => {
  const { view, type, press } = page();
  insertTable({ rows: 2, columns: 2 })(view.state, view.dispatch);
  expect(view.state.doc.firstChild!.type.name).toBe("table");
  for (let i = 0; i < 3; i++) press("Tab");
  expect(view.state.doc.firstChild!.childCount).toBe(2);
  press("Tab");
  type("new");
  expect(view.state.doc.firstChild!.childCount).toBe(3);
  expect(view.state.doc.firstChild!.lastChild!.firstChild!.textContent).toBe("new");
});

test("insertTable works from a selected block, and Tab's new row is one undo step", () => {
  const { view, press, doc } = page("<p>a</p><hr>");
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)));
  expect(insertTable({ rows: 1, columns: 1 })(view.state, view.dispatch)).toBe(true);
  expect(doc()).toBe('doc(paragraph("a"), horizontal_rule, table(table_row(table_cell)))');
  view.dispatch(closeHistory(view.state.tr)); // so the table and its new row are separate undo steps
  press("Tab");
  expect(view.state.doc.lastChild!.childCount).toBe(2);
  expect(view.state.selection.$from.node(-1)).toBe(view.state.doc.lastChild!.lastChild);
  press("Mod-z");
  expect(view.state.doc.lastChild!.childCount).toBe(1);
});

test("an empty paragraph is replaced; without table nodes in the schema, insertTable says no", () => {
  const { view, doc } = page("<p></p>");
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
  insertTable({ rows: 1, columns: 1 })(view.state, view.dispatch);
  expect(doc()).toBe("doc(table(table_row(table_cell)))");
  view.destroy();
  const plain = setup(defineBasicExtension());
  expect(insertTable()(plain.view.state)).toBe(false);
});

test("given twice, the table's keyed plugin is kept once", () => {
  const { view } = setup(union(defineBasicExtension(), defineTable(), defineTable()));
  const keys = view.state.plugins.map((p) => (p as unknown as { key: string }).key);
  expect(keys.filter((k) => k === "selectingCells$")).toHaveLength(1);
});

const grid = (rows: string[][]) => `<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
const cells = (view: EditorView) => {
  const out: string[][] = [];
  view.state.doc.firstChild!.forEach((row) => {
    const line: string[] = [];
    row.forEach((cell) => {
      line.push(cell.textContent);
    });
    out.push(line);
  });
  return out;
};

test("selectTableLine selects a whole row or column", () => {
  const { view } = page(
    grid([
      ["a", "b"],
      ["c", "d"],
    ]),
  );
  expect(selectTableLine(0, { axis: "column", index: 1 })(view.state, view.dispatch)).toBe(true);
  const sel = view.state.selection as CellSelection;
  expect(sel.isColSelection()).toBe(true);
  const picked: string[] = [];
  sel.forEachCell((cell) => picked.push(cell.textContent));
  expect(picked).toEqual(["b", "d"]);
  expect(selectTableLine(0, { axis: "row", index: 5 })(view.state)).toBe(false);
});

test("line actions: insert either side, duplicate, clear, delete; each one undo step", () => {
  const { view, press } = page(
    grid([
      ["a", "b"],
      ["c", "d"],
    ]),
  );
  const run = (line: { axis: "row" | "column"; index: number }, action: Parameters<typeof tableLineAction>[2]) =>
    tableLineAction(0, line, action)(view.state, view.dispatch);
  run({ axis: "row", index: 0 }, "duplicate");
  expect(cells(view)).toEqual([
    ["a", "b"],
    ["a", "b"],
    ["c", "d"],
  ]);
  run({ axis: "column", index: 1 }, "duplicate");
  expect(cells(view)).toEqual([
    ["a", "b", "b"],
    ["a", "b", "b"],
    ["c", "d", "d"],
  ]);
  run({ axis: "column", index: 0 }, "clear");
  expect(cells(view).map((r) => r[0])).toEqual(["", "", ""]);
  run({ axis: "row", index: 1 }, "delete");
  expect(cells(view)).toEqual([
    ["", "b", "b"],
    ["", "d", "d"],
  ]);
  run({ axis: "column", index: 0 }, "before");
  expect(cells(view)[0]).toEqual(["", "", "b", "b"]);
  press("Mod-z");
  expect(cells(view)).toEqual([
    ["", "b", "b"],
    ["", "d", "d"],
  ]);
  press("Mod-z");
  expect(cells(view)).toEqual([
    ["", "b", "b"],
    ["", "b", "b"],
    ["", "d", "d"],
  ]);
});

test("appendTableLine adds a row at the bottom or a column at the right", () => {
  const { view } = page(grid([["a", "b"]]));
  appendTableLine(0, "row")(view.state, view.dispatch);
  appendTableLine(0, "column")(view.state, view.dispatch);
  expect(cells(view)).toEqual([
    ["a", "b", ""],
    ["", "", ""],
  ]);
  expect(appendTableLine(99, "row")(view.state)).toBe(false);
});

test("a drag counts a line a quarter step past its start, then one a step; resizeTable removes only trailing empty lines, as one undo step", () => {
  // Rows: 32px a step, the first at 9px; its columns: 120px, the first at 31px. Back in, the same.
  expect([8, 9, 40, 41, 72, 73].map((d) => dragLineCount(d, 32))).toEqual([0, 1, 1, 2, 2, 3]);
  expect([30, 31, 150, 151, -30, -31, -151].map((d) => dragLineCount(d, 120))).toEqual([0, 1, 1, 2, 0, -1, -2]);

  const { view, press } = page(
    grid([
      ["a", ""],
      ["", ""],
      ["b", ""],
      ["", ""],
    ]),
  );
  view.dispatch(closeHistory(view.state.tr));
  expect(resizeTable(0, "row", 2)(view.state, view.dispatch)).toBe(true);
  expect(cells(view).length).toBe(6);
  press("Mod-z");
  expect(cells(view).length).toBe(4);
  // Back in by five: the empty last row goes, the one with "b" stops it.
  resizeTable(0, "row", -5)(view.state, view.dispatch);
  expect(cells(view)).toEqual([
    ["a", ""],
    ["", ""],
    ["b", ""],
  ]);
  resizeTable(0, "column", -5)(view.state, view.dispatch);
  expect(cells(view)).toEqual([["a"], [""], ["b"]]);
  expect(resizeTable(0, "column", -1)(view.state)).toBe(false);
});

test("resizeTable adds several columns in one step, as a drag's release does", () => {
  const { view, press } = page(
    grid([
      ["a", "b"],
      ["c", "d"],
    ]),
  );
  view.dispatch(closeHistory(view.state.tr));
  expect(resizeTable(0, "column", 3)(view.state, view.dispatch)).toBe(true);
  expect(cells(view)).toEqual([
    ["a", "b", "", "", ""],
    ["c", "d", "", "", ""],
  ]);
  press("Mod-z");
  expect(cells(view)).toEqual([
    ["a", "b"],
    ["c", "d"],
  ]);
});

test("→ at the end of a table that ends the page makes a paragraph after it; exitTable moves to a block that follows", () => {
  const { view, press, type, doc } = page(grid([["a", "b"]]));
  const end = view.state.doc.firstChild!.nodeSize - 3;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)));
  expect(press("ArrowRight")).toBe(true);
  type("after");
  expect(doc()).toBe('doc(table(table_row(table_cell("a"), table_cell("b"))), paragraph("after"))');
  // From the first cell, → is the browser's; exitTable still leaves, to the paragraph now there.
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  expect(press("ArrowRight")).toBe(false);
  expect(exitTable()(view.state, view.dispatch)).toBe(true);
  expect(view.state.selection.$head.parent.textContent).toBe("after");
  expect(view.state.doc.childCount).toBe(2);
});

test("duplicating a row or column beside merged cells copies it after the span and keeps every cell", () => {
  const html = '<table><tr><td colspan="2">ab</td><td>c</td></tr><tr><td>d</td><td>e</td><td>f</td></tr></table>';
  const columns = page(html);
  tableLineAction(0, { axis: "column", index: 0 }, "duplicate")(columns.view.state, columns.view.dispatch);
  expect(columns.view.state.doc.firstChild!.textContent).toBe("ababcdedf");
  columns.view.destroy();
  const rows = page('<table><tr><td rowspan="2">a</td><td>b</td></tr><tr><td>c</td></tr><tr><td>d</td><td>e</td></tr></table>');
  tableLineAction(0, { axis: "row", index: 0 }, "duplicate")(rows.view.state, rows.view.dispatch);
  expect(rows.view.state.doc.firstChild!.textContent).toBe("abcabde");
});

test("insertTable in an empty block that must stay first, like a page's title, goes after it", () => {
  const titled = union(
    defineBasicExtension(),
    defineTable(),
    withPriority(defineNodes({ doc: { content: "title block+" } }), Priority.high),
    defineNodes({ title: { content: "text*", marks: "", toDOM: () => ["h1", 0] } }),
  );
  const { view } = setup(titled);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
  expect(insertTable()(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.child(0).type.name).toBe("title");
  expect(view.state.doc.child(1).type.name).toBe("table");
});
