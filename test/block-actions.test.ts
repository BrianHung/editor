import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { blockActions } from "@editor-components/extensions/block-actions";
import { table } from "@editor-components/table";
import { setup, tagged } from "@editor-components/test-utils";
import { NodeSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";

// Block actions beside a table, a package above extensions: the table moves as a block, its cells don't.

let ed: ReturnType<typeof setup> | undefined;
afterEach(() => ed?.destroy());

/** The position just inside the first textblock whose text is `text`. */
const posOf = (view: ReturnType<typeof setup>["view"], text: string) => {
  let at = -1;
  view.state.doc.descendants((n, pos) => {
    if (at < 0 && n.isTextblock && n.textContent === text) at = pos + 1;
    return at < 0;
  });
  return at;
};

// A selected table (the block handle's NodeSelection) is a block: it moves, duplicates and deletes
// with the block actions, though its rows and cells don't.
test("a selected table is a block that moves and duplicates", () => {
  const extension = union(basicSetup(), table(), blockActions());
  const { doc, p, table: tableNode, table_row, table_cell } = tagged<"table" | "table_row" | "table_cell">(extension);
  ed = setup(extension, doc(tableNode(table_row(table_cell(p("a")))), p("B")));
  const { view, run } = ed;
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
  expect(blockActions.rangeOf(view.state)).not.toBeNull();
  expect(run(blockActions.moveDown)).toBe(true);
  expect(view.state.doc.child(0).textContent).toBe("B");
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, view.state.doc.child(0).nodeSize)));
  expect(run(blockActions.duplicate)).toBe(true);
  expect(view.state.doc.childCount).toBe(3);
});

test("table cells don't move or duplicate as blocks", () => {
  const { view, press, select } = (ed = setup(union(basicSetup(), table()), ({ doc, table, td, tr }) =>
    doc(table(tr(td("a"), td("b")), tr(td("c"), td("d")))),
  ));
  const before = view.state.doc.toString();
  select(posOf(view, "b"));
  press("Mod-Shift-ArrowUp");
  press("Mod-d");
  expect(view.state.doc.toString()).toBe(before);
});
