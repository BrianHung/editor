import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { deleteBackward } from "@editor-components/core";
import { setup, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { toggleFoldAt } from "../src/toggle-list";

// Backspace at the start of a code block joins its text to the line before. ProseMirror's own join
// (`joinMaybeClear`, through `clearIncompatible`) turns the code's "\n"s into the schema's
// `linebreakReplacement` (hard_break), as a code block after a plain paragraph shows. The joins
// beside a folded toggle and after a list do the same.

test("control: after a paragraph, code lines become breaks", () => {
  const extension = basicSetup();
  const { doc, p, pre } = tagged(extension);
  const ed = setup(extension, doc(p("A"), pre("<a>x\ny")));
  ed.run(deleteBackward);
  expect(ed.doc()).toBe('doc(paragraph("A"), paragraph("x", hard_break, "y"))');
  ed.destroy();
});

test("after a folded toggle, code lines become hard breaks", () => {
  // after a folded toggle, the summary gets the code's lines as hard breaks, no raw newline
  const extension = basicSetup();
  const { doc, p, li, pre, toggle_list } = tagged<"toggle_list">(extension);
  const ed = setup(extension, doc(toggle_list(li(p("A"), p("body"))), pre("x\ny")));
  expect(ed.run(toggleFoldAt(1))).toBe(true);
  ed.select(ed.view.state.doc.child(0).nodeSize + 1);
  ed.run(deleteBackward);
  expect(ed.view.state.doc.firstChild?.firstChild?.firstChild?.textContent).not.toContain("\n");
  ed.destroy();
});

test.each(["nested", "flat"] as const)("%s: after an open list, code lines become hard breaks", (lists) => {
  // %s: after an open list, the last line gets the code's lines as hard breaks, no raw newline
  const extension = lists === "flat" ? flatListSetup() : basicSetup();
  const { doc, p, ul, li, pre, list } = tagged<"list">(extension);
  const ed = setup(extension, doc(lists === "flat" ? list(p("body")) : ul(li(p("body"))), pre("x\ny")));
  ed.select(ed.view.state.doc.child(0).nodeSize + 1);
  ed.run(deleteBackward);
  expect(ed.view.state.doc.textContent).not.toContain("\n");
  expect(ed.doc()).toContain('paragraph("bodyx", hard_break, "y")');
  ed.destroy();
});
