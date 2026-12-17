import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { collabPeers } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { columns } from "../src";

const extension = union(basicSetup(), columns());
const row = (...columns: string[]) => `<div data-node="column_list">${columns.map((c) => `<div data-node="column">${c}</div>`).join("")}</div>`;

test("two peers each deleting a column leave one, unwrapped once", () => {
  // two peers who each delete a column leave one: neither unwraps the row as the other's edit arrives, and the next edit made here unwraps it once
  const {
    peers: [a, b],
    sync,
  } = collabPeers(`${row("<p>A</p>", "<p>B</p>", "<p>C</p>")}<p>end</p>`, { a: extension, b: extension });
  // Each column is 5 wide: open, paragraph of one letter, close. B's starts at 6, C's at 11.
  a!.edit((s) => s.tr.delete(6, 11));
  b!.edit((s) => s.tr.delete(11, 16));
  sync();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  expect(a!.state.doc.toString()).toBe('doc(column_list(column(paragraph("A"))), paragraph("end"))');

  b!.edit((s) => s.tr.insertText("!", s.doc.content.size - 1));
  sync();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  expect(a!.state.doc.toString()).toBe('doc(paragraph("A"), paragraph("end!"))');
});

test("peer widths and a new column sum to 1 after the next edit", () => {
  // a peer's widths and another's new column meet as widths that sum to 1, filled in by the next edit made here
  const {
    peers: [a, b],
    sync,
  } = collabPeers(row("<p>A</p>", "<p>B</p>"), { a: extension, b: extension });
  a!.edit((s) => s.tr.setNodeAttribute(1, "width", 0.3).setNodeAttribute(6, "width", 0.7));
  b!.edit((s) => s.tr.insert(11, s.schema.nodes.column!.create(null, s.schema.nodes.paragraph!.create())));
  sync();
  a!.edit((s) => s.tr.insertText("!", 3));
  sync();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  const widths = a!.state.doc.firstChild!.content.content.map((c) => c.attrs.width as number);
  expect(widths.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 3);
});
