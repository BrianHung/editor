import { basicSetup } from "@editor-components/basic";
import { createState } from "@editor-components/core";
import { expect, test } from "vitest";
import { table } from "../src";
import { dragLineCount, moveTarget, tableAnchor } from "../src/dom";
import { tableLineLanding } from "../src/move";

const extension = [basicSetup(), table()];

test("a drag adds a line a quarter of one in, then one per step", () => {
  // dragging a "+" bar: no line until a quarter of a step, then one more per step, removing them going back
  expect([0, 7, 9, 40, 72, 73, -9, -40].map((d) => dragLineCount(d, 32))).toEqual([0, 0, 1, 1, 2, 3, -1, -1]);
  expect(dragLineCount(100, 0)).toBe(0);
});

test("a part scrolled out of view has no anchor", () => {
  // the controls hang on the table's edges; the column "+" bar and corner go while the table's right edge is scrolled away, unless dragged
  const hovered = {
    pos: 0,
    rect: new DOMRect(0, 0, 400, 60),
    visible: new DOMRect(0, 0, 300, 60),
    row: { index: 1, count: 3, rect: new DOMRect(0, 20, 400, 20) },
    column: { index: 0, count: 4, rect: new DOMRect(0, 0, 100, 60) },
  };
  expect(tableAnchor(hovered, "grip", "row")?.getBoundingClientRect().toJSON()).toMatchObject({ x: 0, y: 20, width: 0, height: 20 });
  expect(tableAnchor(hovered, "add", "row")?.getBoundingClientRect().toJSON()).toMatchObject({ x: 0, y: 60, width: 300 });
  expect(tableAnchor(hovered, "add", "column")).toBeNull();
  expect(tableAnchor(hovered, "corner")).toBeNull();
  expect(tableAnchor(hovered, "corner", "row", ["row", "column"])?.getBoundingClientRect().toJSON()).toMatchObject({ x: 400, y: 60 });
});

test("a row dragged over merged rows lands past them", () => {
  // a row dragged over rows merged together lands past them, and its drop line is drawn there
  // Four rows 20px high; rows 1 and 2 merged in the first column.
  const html = '<table><tr><td>a</td><td>b</td></tr><tr><td rowspan="2">c</td><td>d</td></tr><tr><td>e</td></tr><tr><td>f</td><td>g</td></tr></table>';
  let state = createState(extension, { content: html });
  const node = state.doc.firstChild!;
  // Row 0 dropped on row 1 goes after row 2, the row merged with it.
  expect(tableLineLanding(node, "row", 0, 1)?.at).toBe(3);
  expect(tableLineLanding(node, "row", 3, 3)).toBeNull();
  const element = document.createElement("div");
  element.innerHTML = html;
  const dom = element.querySelector("table")!;
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const row = this.closest("tr");
    return new DOMRect(0, row ? row.rowIndex * 20 : 0, 200, row ? 20 : 80);
  };
  try {
    const landing = (to: number) => tableLineLanding(node, "row", 0, to)?.at ?? null;
    expect(moveTarget(dom, "row", 0, 10, 30, landing)?.anchor.getBoundingClientRect().top).toBe(60);
    // Without the landing, the edge after the row under the pointer.
    expect(moveTarget(dom, "row", 0, 10, 30)?.anchor.getBoundingClientRect().top).toBe(40);
  } finally {
    Element.prototype.getBoundingClientRect = original;
  }
  // And the move puts it there.
  table.moveLineAt(0, { axis: "row", index: 0 }, 1)(state, (tr) => (state = state.apply(tr)));
  expect(state.doc.firstChild!.child(2).textContent).toBe("ab");
});
