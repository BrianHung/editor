import { defineBasicExtension } from "@editor-components/basic";
import { deleteBackward } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import type { Transaction } from "prosemirror-state";
import { expect, test } from "vitest";

// Backspace at the start of a toggle heading lifts its content out rather than rebuilding it, so a
// comment, another peer's cursor or a saved range inside it maps through.

test("Backspace at the start of a toggle heading keeps positions in its body", () => {
  const ed = setup(defineBasicExtension(), `<div data-node="toggle_heading"><h1>AB</h1><p>body</p></div>`);
  // toggle_heading 0 > heading 1, "AB" 2..4; paragraph 5, "body" 6..10.
  ed.select(2);
  let made: Transaction | undefined;
  const dispatch = (tr: Transaction) => {
    made = tr;
    ed.view.dispatch(tr);
  };
  deleteBackward(ed.view.state, dispatch, ed.view);
  expect(made?.doc.toString()).toBe('doc(heading("AB"), paragraph("body"))');
  // "o" in "body", untouched, moves back by the one wrapper token, not deleted.
  expect(made?.mapping.mapResult(7).deleted).toBe(false);
  expect(made?.mapping.map(7)).toBe(6);
  ed.destroy();
});
