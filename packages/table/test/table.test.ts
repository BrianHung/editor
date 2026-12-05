import { type Extension, createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { closeHistory } from "prosemirror-history";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineTable, insertTable } from "../src";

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
