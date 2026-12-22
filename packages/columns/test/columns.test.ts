import { undo, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { callout } from "@editor-components/extensions/callout";
import { afterEach, expect, test } from "vitest";
import { columns } from "../src";
import { setup, type Tagged, tagged } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: Parameters<typeof setup>[1]) => (current = setup(union(basicSetup(), columns()), content));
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

test("a row left with one column unwraps around the cursor", () => {
  const { view, doc, select } = page(row("<p>A</p><p>A2</p>", "<p>B</p>"));
  select(at(view, "A2") + 2);
  // B's column goes: the row unwraps, and the cursor is still after the A2's "A".
  const b = at(view, "B");
  view.dispatch(view.state.tr.delete(b - 1, b + 4));
  expect(doc()).toBe('doc(paragraph("A"), paragraph("A2"))');
  expect(view.state.selection.from).toBe(at(view, "A2") + 2);
});

test("a pasted row flattens; unsized columns get equal shares", () => {
  // a row pasted into a column is flattened into it; a column with no width in a sized row gets an equal share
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

  columns.setWidths([0.3, 0.7], 0)(view.state, view.dispatch);
  const col = view.state.schema.nodes.column!.create(null, view.state.schema.nodes.paragraph!.create());
  view.dispatch(view.state.tr.insert(view.state.doc.firstChild!.nodeSize - 1, col));
  expect(view.state.doc.firstChild!.content.content.map((c) => c.attrs.width)).toEqual([0.225, 0.525, 0.25]);
});

test("/3 columns replaces an empty line; Turn into keeps text", () => {
  // /3 columns takes an empty line's place, with the cursor in the first; Turn into keeps the text
  const { view, doc, select, type } = page(({ doc, p }) => doc(p("Intro"), p()));
  select(at(view, "") + 1);
  view.dispatch(view.state.tr);
  columns.insert(3)(view.state, view.dispatch);
  type("One");
  expect(doc()).toBe('doc(paragraph("Intro"), column_list(column(paragraph("One")), column(paragraph), column(paragraph)))');

  // Not inside a column: they never nest.
  expect(columns.wrap(2)(view.state)).toBe(false);
  select(3);
  columns.wrap(2)(view.state, view.dispatch);
  expect(doc()).toBe(
    'doc(column_list(column(paragraph("Intro")), column(paragraph)), column_list(column(paragraph("One")), column(paragraph), column(paragraph)))',
  );
  expect(view.state.selection.$from.parent.textContent).toBe("Intro");
});

test("dropping beside a block or column makes or grows a row", () => {
  // a block dropped beside another makes a row; beside a column, a new column; leaving one column unwraps it
  const { view, doc } = page(({ doc, p }) => doc(p("A"), p("B"), p("C")));
  const move = (text: string, target: number, side: "left" | "right") => {
    const pos = at(view, text);
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    return columns.placeBeside({ from: pos, to: pos + view.state.doc.nodeAt(pos)!.nodeSize, target, side })(view.state, view.dispatch);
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

test("placeBeside refuses a block that holds the dragged one", () => {
  const { view, doc } = page(({ doc, p, quote }) => doc(quote(p("A")), p("B")));
  const quote = 0;
  const a = at(view, "A");
  const command = columns.placeBeside({ from: a, to: a + view.state.doc.nodeAt(a)!.nodeSize, target: quote, side: "right" });
  expect(command(view.state)).toBe(false);
  expect(command(view.state, view.dispatch)).toBe(false);
  expect(doc()).toBe('doc(blockquote(paragraph("A")), paragraph("B"))');
});

test("Backspace at a column's start joins it to the one before", () => {
  // Backspace at a column's start joins it to the column before, which then gives way
  const { view, doc, select, press } = page(`${row("<p>A</p><p>A2</p>", "<p>B</p>")}<p>After</p>`);
  select(at(view, "B") + 1);
  press("Backspace");
  expect(doc()).toBe('doc(paragraph("A"), paragraph("A2B"), paragraph("After"))');
  expect(view.state.selection.from).toBe(at(view, "A2B") + 3);
});

test("Backspace joins columns only into a fitting line", () => {
  // Backspace at a column's start joins only into a line that takes its content as it is; otherwise it selects the block before
  const extension = union(basicSetup(), columns());
  const b = tagged<"code_block" | "code_figure" | "code_caption" | "column_list" | "column" | "strong">(extension);
  const code = b.code_block;
  const figure = b.code_figure(code("code"), b.code_caption("cap"));
  for (const last of [code("code"), figure, b.hr()]) {
    const doc = b.doc(b.column_list(b.column(b.p("a"), last), b.column(b.p("<a>b", b.strong("c"), b.br(), "d"))));
    current = setup(extension, doc);
    current.press("Backspace");
    expect(current.view.state.doc.eq(doc), `${last}`).toBe(true);
    const { selection } = current.view.state;
    expect(selection instanceof NodeSelection && selection.node.eq(last), `${last}`).toBe(true);
    current.destroy();
  }
  current = setup(extension, b.doc(b.column_list(b.column(code("code")), b.column(b.p("<a>b")))));
  current.press("Backspace");
  expect(current.doc()).toBe('doc(code_block("codeb"))');
});

test("Backspace after a row joins into its last column", () => {
  // Backspace at the start of a line after a row joins it to the end of the row's last column
  const { view, doc, select, press } = page(`${row("<p>A</p>", "<p>B</p>")}<p>C</p>`);
  select(at(view, "C") + 1);
  press("Backspace");
  expect(doc()).toBe('doc(column_list(column(paragraph("A")), column(paragraph("BC"))))');
  expect(view.state.selection.from).toBe(at(view, "BC") + 2);
});

test("Backspace on a nested item first in a column lifts it", () => {
  // Backspace at the start of a list item with items under it, first in a column, takes the item out of the list, its children kept
  const { view, doc, select, press } = page(row("<p>A</p>", "<ul><li><p>x</p><ul><li><p>child</p></li></ul></li></ul>"));
  select(at(view, "x") + 1);
  press("Backspace");
  expect(doc()).toBe('doc(column_list(column(paragraph("A")), column(paragraph("x"), bullet_list(list_item(paragraph("child"))))))');
});

test("Backspace on a column's first list item makes it text", () => {
  // Backspace at the start of a column's first list item makes it text where it is, as anywhere else
  for (const [list, close] of [
    ["<ol><li><p>t2</p></li><li><p>t3</p></li></ol>", 'column(paragraph("t2"), ordered_list(list_item(paragraph("t3"))))'],
    ["<ul><li><p>t2</p></li></ul>", 'column(paragraph("t2"))'],
  ]) {
    const { view, doc, select, press, run } = page(row("<p>t1</p>", list!));
    const before = doc();
    select(at(view, "t2") + 1);
    press("Backspace");
    expect(doc()).toBe(`doc(column_list(column(paragraph("t1")), ${close}))`);
    run(undo);
    expect(doc()).toBe(before);
    current!.destroy();
  }
  current = undefined;
});

test("Backspace on a special block starting a column keeps it", () => {
  // Backspace at the start of a to-do, a toggle heading or a flat list's item that begins a column does what it does anywhere: the column stays
  for (const flat of [false, true]) {
    const extension = union(flat ? flatListSetup() : basicSetup(), columns());
    const b = tagged<"list" | "checklist_item" | "toggle_heading" | "column_list" | "column">(extension);
    const blocks: [Tagged, string][] = flat
      ? [
          [b.list({ kind: "bullet" }, b.p("<a>t2")), 'paragraph("t2")'],
          [b.list({ kind: "task" }, b.p("<a>t2")), 'paragraph("t2")'],
        ]
      : [
          [b.checklist_item("<a>t2"), 'paragraph("t2")'],
          [b.toggle_heading(b.h1("<a>t2")), 'heading("t2")'],
        ];
    for (const [block, after] of blocks) {
      const doc = b.doc(b.column_list(b.column(b.p("t1")), b.column(block)));
      current = setup(extension, doc);
      const { view, press, run } = current;
      press("Backspace");
      expect(current.doc(), `${block}`).toBe(`doc(column_list(column(paragraph("t1")), column(${after})))`);
      run(undo);
      expect(view.state.doc.eq(doc)).toBe(true);
      current.destroy();
    }
  }
  current = undefined;
});

test("Quote or Callout across a row wraps each column's blocks", () => {
  // Quote or Callout over blocks before a row and in its columns keeps the columns: each column's blocks are wrapped in it
  for (const [id, open, close] of [
    ["quote", "<blockquote>", "</blockquote>"],
    ["callout", "<aside data-node='callout'><div data-slot='callout-body'>", "</div></aside>"],
  ]) {
    current = setup(union(basicSetup(), callout(), columns()), `${open}<p>a</p>${close}${row("<p>b</p>", "<p>c</p>")}`);
    const { view, run } = current;
    const before = view.state.doc;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at(view, "a") + 1, at(view, "c") + 2)));
    run(blockTypesOf(view.state).find((type) => type.id === id)!.turnInto!);
    const node = id === "quote" ? "blockquote" : id;
    expect(current.doc()).toBe(`doc(${node}(paragraph("a")), column_list(column(${node}(paragraph("b"))), column(${node}(paragraph("c")))))`);
    run(undo);
    expect(view.state.doc.eq(before), id).toBe(true);
    current.destroy();
  }
  current = undefined;
});

test("a preview draws column shares without changing the doc", () => {
  // a preview draws shares on a row's columns, leaving the document alone, until it changes
  const { view } = page(row("<p>A</p>", "<p>B</p>"));
  const pos = at(view, "A") - 2;
  const width = () =>
    [...view.dom.querySelectorAll<HTMLElement>("[data-node=column]")].map(
      (c) => c.style.getPropertyValue("--editor-column-preview-width") || c.style.getPropertyValue("--editor-column-width"),
    );
  const before = view.state.doc;
  expect(columns.previewWidths([0.3], pos)(view.state)).toBe(false);
  expect(columns.previewWidths([0.3, 0.7], pos + 1)(view.state)).toBe(false);
  expect(columns.previewWidths([0.3, 0.7], pos)(view.state, view.dispatch)).toBe(true);
  expect(width()).toEqual(["0.3", "0.7"]);
  expect(view.state.doc).toBe(before);
  expect(columns.widthsPreviewOf(view.state)).toEqual({ pos, widths: [0.3, 0.7] });
  // Storing widths ends it: the columns draw their own.
  columns.setWidths([0.6, 0.4], pos)(view.state, view.dispatch);
  expect(columns.widthsPreviewOf(view.state)).toBeNull();
  expect(width()).toEqual(["0.6", "0.4"]);
  columns.previewWidths([0.2, 0.8], pos)(view.state, view.dispatch);
  expect(width()).toEqual(["0.2", "0.8"]);
  columns.previewWidths(null, pos)(view.state, view.dispatch);
  expect(width()).toEqual(["0.6", "0.4"]);
});

test("two editors from one extension each draw their own columns", () => {
  const extension = union(basicSetup(), columns());
  const a = setup(extension, row("<p>A</p>", "<p>B</p>"));
  const b = setup(extension, row("<p>A</p>", "<p>B</p>"));
  columns.setWidths([0.6, 0.4], at(a.view, "A") - 2)(a.view.state, a.view.dispatch);
  const width = (view: typeof a.view) => view.dom.querySelector<HTMLElement>("[data-node=column]")!.style.getPropertyValue("--editor-column-width");
  expect([width(a.view), width(b.view)]).toEqual(["0.6", ""]);
  a.destroy();
  b.destroy();
});

test("Turn into 2 columns puts the block in the first of two", () => {
  const { view, doc, select } = page(({ doc, p }) => doc(p("Intro"), p("Two")));
  select(9);
  blockTypesOf(view.state).find((t) => t.id === "columns-2")!.turnInto!(view.state, view.dispatch);
  expect(doc()).toBe('doc(paragraph("Intro"), column_list(column(paragraph("Two")), column(paragraph)))');
});
