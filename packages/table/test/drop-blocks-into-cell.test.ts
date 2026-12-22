// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { table } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// Paragraphs pasted into a cell become its lines (`intoCell`). The same paragraphs dragged into a cell
// should too: ProseMirror runs `transformPasted` for a drop, but `intoCell` reads the cell from the
// selection, which on a drop is the dragged text outside the table, not the drop point.
test.each([false, true])("paragraphs dropped into a cell become lines (moved: %s)", (move) => {
  // paragraphs dropped into a cell become its lines, as pasted ones do, and end selected there (moved: %s)
  const { view, doc } = (current = setup(union(basicSetup(), table({ resizable: false })), ({ doc, p, table, td, tr }) =>
    doc(p("x"), p("y"), table(tr(td("a"), td("b")))),
  ));
  // Select "x" to "y" across the two paragraphs: what is dragged.
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5)));
  const slice = view.state.selection.content();
  // The drop lands at the end of the cell "a": doc: p(x)=0..3, p(y)=3..6, table at 6, row 7, cell 8, "a" 9..10.
  const target = 10;
  expect(view.state.doc.resolve(target).parent.type.name).toBe("table_cell");
  view.dragging = { slice, move } as typeof view.dragging;
  view.posAtCoords = () => ({ pos: target, inside: 8, affinity: 0 });
  const event = new Event("drop", { bubbles: true, cancelable: true }) as DragEvent;
  Object.assign(event, { clientX: 1, clientY: 1, dataTransfer: { getData: () => "", files: [], types: [] } });
  view.dom.dispatchEvent(event);
  // As a paste into the cell gives: the cell's text, then the lines, joined by a line break.
  expect(doc()).toContain('table_cell("ax", hard_break, "y")');
  const { from, to, $from, $to } = view.state.selection;
  expect([$from.parent.type.name, $to.parent.type.name]).toEqual(["table_cell", "table_cell"]);
  expect(view.state.doc.textBetween(from, to, "", "\n")).toBe("x\ny");
});
