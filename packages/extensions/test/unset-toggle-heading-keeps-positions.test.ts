import { basicSetup } from "@editor-components/basic";
import { deleteBackward } from "@editor-components/core";
import { setup, tagged } from "@editor-components/test-utils";
import type { Transaction } from "prosemirror-state";
import { expect, test } from "vitest";

// Backspace at the start of a toggle heading lifts its content out rather than rebuilding it, so a
// comment, another peer's cursor or a saved range inside it maps through.

test("Backspace at a toggle heading's start keeps body positions", () => {
  const extension = basicSetup();
  const { doc, h1, p, toggle_heading } = tagged<"toggle_heading">(extension);
  // toggle_heading 0 > heading 1, "AB" 2..4; paragraph 5, "body" 6..10.
  const ed = setup(extension, doc(toggle_heading(h1("<a>AB"), p("body"))));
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
