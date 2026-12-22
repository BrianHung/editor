import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { CellSelection, TableMap } from "prosemirror-tables";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { table } from "../src";

let view: EditorView | undefined;
afterEach(() => view?.destroy());

const grid = (rows: number, columns: number) =>
  `<table>${Array.from({ length: rows }, (_, r) => `<tr>${Array.from({ length: columns }, (_, c) => `<td>${r}${c}</td>`).join("")}</tr>`).join("")}</table>`;

/** Each cell's edges of the selection, by row: the cells' `data-selection-edge`, "" for none. */
function edges(top: number, left: number, bottom: number, right: number) {
  view?.destroy();
  const state = createState(union(basicSetup(), table()), { content: grid(3, 3) });
  view = new EditorView(document.createElement("div"), { state });
  const map = TableMap.get(state.doc.firstChild!);
  const at = (row: number, column: number) => 1 + map.map[row * map.width + column]!;
  view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, at(top, left), at(bottom, right))));
  return [...view.dom.querySelectorAll("tr")].map((row) => [...row.querySelectorAll("td")].map((cell) => cell.getAttribute("data-selection-edge") ?? ""));
}

test("a cell range marks its edges on the cells along them", () => {
  // a cell range marks the edges of the range on the cells along them, for a look to outline it
  expect(edges(0, 0, 1, 1)).toEqual([
    ["top left", "top right", ""],
    ["bottom left", "bottom right", ""],
    ["", "", ""],
  ]);
});

test("one cell has every edge; a row's cells mark row edges", () => {
  // one selected cell has every edge; a row's cells, top and bottom, and the row's ends
  expect(edges(1, 1, 1, 1)[1]).toEqual(["", "top bottom left right", ""]);
  expect(edges(2, 0, 2, 2)[2]).toEqual(["top bottom left", "top bottom", "top bottom right"]);
});

test("a text selection marks no cell", () => {
  const state = createState(union(basicSetup(), table()), { content: grid(2, 2) });
  view = new EditorView(document.createElement("div"), { state });
  expect(view.dom.querySelectorAll("[data-selection-edge]")).toHaveLength(0);
});
