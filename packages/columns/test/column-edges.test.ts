import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, stateOf, tagged } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { NodeSelection, Selection, SelectionRange } from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";
import { expect, test } from "vitest";
import { defineColumns, insertColumns, placeBeside, setColumnWidths, wrapInColumns } from "../src";

const extension = union(defineBasicExtension(), defineColumns());
const builders = tagged(extension);
const { doc, p } = builders;
const need = (name: string): Builder => {
  const builder = (builders as unknown as Record<string, Builder | undefined>)[name];
  if (!builder) throw new Error(`No ${name} in the schema`);
  return builder;
};
const row = need("column_list");
const column = need("column");

test("a block leaves its column (which keeps another block) for a new column beside it", () => {
  // row(column(p(A)), column(p(B1), p(B2))): column B at 5, B1 at 6..10
  const start = doc(row(column(p("A")), column(p("B1"), p("B2"))));
  const colB = 6;
  expect(start.nodeAt(colB)?.type.name).toBe("column");
  expect(start.nodeAt(7)?.textContent).toBe("B1");
  apply(extension, start, placeBeside({ from: 7, to: 11, target: colB, side: "right" }), doc(row(column(p("A")), column(p("B2")), column(p("B1")))));
});

test("setColumnWidths refuses shares a column can't have", () => {
  apply(extension, doc(row(column(p("A")), column(p("B")))), setColumnWidths([-1, 2], 0), null);
});

test("insertColumns after a block selected whole", () => {
  const start = doc(p("A"), p("B"));
  const state = stateOf(extension, start);
  const s = state.apply(state.tr.setSelection(NodeSelection.create(state.doc, 3)));
  expect(insertColumns(2)(s)).toBe(true);
});

/** A selection of whole blocks, as block-selection's is: neither text nor node. */
class Blocks extends Selection {
  constructor(doc: Node, from: number, to: number) {
    super(doc.resolve(from), doc.resolve(to), [new SelectionRange(doc.resolve(from), doc.resolve(to))]);
  }
  map(doc: Node, mapping: Mappable): Selection {
    return new Blocks(doc, mapping.map(this.from), mapping.map(this.to, -1));
  }
  eq(other: Selection) {
    return other instanceof Blocks && other.from === this.from && other.to === this.to;
  }
  toJSON() {
    return { type: "blocks", from: this.from, to: this.to };
  }
}

test("wrapInColumns keeps a selection of whole blocks on those blocks", () => {
  const start = stateOf(extension, doc(p("A"), p("B")));
  let state = start.apply(start.tr.setSelection(new Blocks(start.doc, 0, start.doc.content.size)));
  wrapInColumns(2)(state, (tr) => (state = state.apply(tr)));
  expect(state.selection).toBeInstanceOf(Blocks);
  expect([state.selection.from, state.selection.to]).toEqual([2, 8]);
});
