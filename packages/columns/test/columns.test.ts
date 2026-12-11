import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { NodeSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { defineColumns, insertColumns, placeBeside, setColumnWidths, wrapInColumns } from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: string) => (current = setup(union(defineBasicExtension(), defineColumns()), content));
afterEach(() => current?.destroy());

const row = (...columns: string[]) => `<div data-node="column_list">${columns.map((c) => `<div data-node="column">${c}</div>`).join("")}</div>`;
/** The position of the block whose text is `text`. */
const at = (view: ReturnType<typeof setup>["view"], text: string) => {
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (node.isTextblock && node.textContent === text) found = pos;
  });
  return found;
};

test("a row left with one column gives way to its blocks, the cursor staying in them", () => {
  const { view, doc, select } = page(row("<p>A</p><p>A2</p>", "<p>B</p>"));
  select(at(view, "A2") + 2);
  // B's column goes: the row unwraps, and the cursor is still after the A2's "A".
  const b = at(view, "B");
  view.dispatch(view.state.tr.delete(b - 1, b + 4));
  expect(doc()).toBe('doc(paragraph("A"), paragraph("A2"))');
  expect(view.state.selection.from).toBe(at(view, "A2") + 2);
});

test("a row pasted into a column is flattened into it; a column with no width in a sized row gets an equal share", () => {
  const { view, doc } = page(row("<p>A</p>", "<p>B</p>"));
  const nested = view.state.schema.nodeFromJSON({
    type: "column_list",
    content: [
      { type: "column", content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }] },
      { type: "column", content: [{ type: "paragraph", content: [{ type: "text", text: "y" }] }] },
    ],
  });
  view.dispatch(view.state.tr.insert(at(view, "A") + 3, nested));
  expect(doc()).toBe('doc(column_list(column(paragraph("A"), paragraph("x"), paragraph("y")), column(paragraph("B"))))');

  setColumnWidths([0.3, 0.7], 0)(view.state, view.dispatch);
  const col = view.state.schema.nodes.column!.create(null, view.state.schema.nodes.paragraph!.create());
  view.dispatch(view.state.tr.insert(view.state.doc.firstChild!.nodeSize - 1, col));
  expect(view.state.doc.firstChild!.content.content.map((c) => c.attrs.width)).toEqual([0.225, 0.525, 0.25]);
});

test("/3 columns takes an empty line's place, with the cursor in the first; Turn into keeps the text", () => {
  const { view, doc, select, type } = page("<p>Intro</p><p></p>");
  select(at(view, "") + 1);
  view.dispatch(view.state.tr);
  insertColumns(3)(view.state, view.dispatch);
  type("One");
  expect(doc()).toBe('doc(paragraph("Intro"), column_list(column(paragraph("One")), column(paragraph), column(paragraph)))');

  // Not inside a column: they never nest.
  expect(wrapInColumns(2)(view.state)).toBe(false);
  select(3);
  wrapInColumns(2)(view.state, view.dispatch);
  expect(doc()).toBe(
    'doc(column_list(column(paragraph("Intro")), column(paragraph)), column_list(column(paragraph("One")), column(paragraph), column(paragraph)))',
  );
  expect(view.state.selection.$from.parent.textContent).toBe("Intro");
});

test("a block dropped beside another makes a row; beside a column, a new column; leaving one column unwraps it", () => {
  const { view, doc } = page("<p>A</p><p>B</p><p>C</p>");
  const move = (text: string, target: number, side: "left" | "right") => {
    const pos = at(view, text);
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    return placeBeside({ from: pos, to: pos + view.state.doc.nodeAt(pos)!.nodeSize, target, side })(view.state, view.dispatch);
  };
  expect(move("B", at(view, "A"), "right")).toBe(true);
  expect(doc()).toBe('doc(column_list(column(paragraph("A")), column(paragraph("B"))), paragraph("C"))');
  expect(view.state.selection).toBeInstanceOf(NodeSelection);

  // C to the left of A's column: three columns.
  expect(move("C", at(view, "A") - 1, "left")).toBe(true);
  expect(doc()).toBe('doc(column_list(column(paragraph("C")), column(paragraph("A")), column(paragraph("B"))))');

  // Beside its own column it stays put.
  expect(move("C", at(view, "C") - 1, "right")).toBe(false);

  // A and B out to a new row with D: the row they leave has one column, and gives way to C.
  view.dispatch(view.state.tr.insert(view.state.doc.content.size, view.state.schema.nodes.paragraph!.create(null, view.state.schema.text("D"))));
  move("A", at(view, "D"), "left");
  move("B", at(view, "D") - 1, "left");
  expect(doc()).toBe('doc(paragraph("C"), column_list(column(paragraph("A")), column(paragraph("B")), column(paragraph("D"))))');
});

test("Backspace at a column's start joins it to the column before, which then gives way", () => {
  const { view, doc, select, press } = page(`${row("<p>A</p><p>A2</p>", "<p>B</p>")}<p>After</p>`);
  select(at(view, "B") + 1);
  press("Backspace");
  expect(doc()).toBe('doc(paragraph("A"), paragraph("A2B"), paragraph("After"))');
  expect(view.state.selection.from).toBe(at(view, "A2B") + 3);
});

test("a plain view keeps the width a resize draws on a column, until its own width changes", async () => {
  const { view } = page(row("<p>A</p>", "<p>B</p>"));
  const column = view.dom.querySelector<HTMLElement>("[data-node=column]")!;
  column.style.setProperty("--editor-column-width", "0.3");
  // The view's DOM observer runs on the mutation, after a microtask.
  await new Promise((resolve) => setTimeout(resolve));
  expect(view.dom.querySelector("[data-node=column]")).toBe(column);
  expect(column.style.getPropertyValue("--editor-column-width")).toBe("0.3");
  setColumnWidths([0.6, 0.4], at(view, "A") - 2)(view.state, view.dispatch);
  expect(view.dom.querySelector("[data-node=column]")).toBe(column);
  expect(column.getAttribute("data-width")).toBe("0.6");
  expect(column.style.getPropertyValue("--editor-column-width")).toBe("0.6");
});

test("two editors from one extension each draw their own columns", () => {
  const extension = union(defineBasicExtension(), defineColumns());
  const a = setup(extension, row("<p>A</p>", "<p>B</p>"));
  const b = setup(extension, row("<p>A</p>", "<p>B</p>"));
  setColumnWidths([0.6, 0.4], at(a.view, "A") - 2)(a.view.state, a.view.dispatch);
  const width = (view: typeof a.view) => view.dom.querySelector<HTMLElement>("[data-node=column]")!.style.getPropertyValue("--editor-column-width");
  expect([width(a.view), width(b.view)]).toEqual(["0.6", ""]);
  a.destroy();
  b.destroy();
});
