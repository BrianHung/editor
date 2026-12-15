import { defineBasicExtension } from "@editor-components/basic";
import { deleteBackward, deleteForward } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { isFolded, toggleFoldAt } from "../src/toggle-list";

// What is folded away is hidden: Backspace and Delete next to a folded toggle join with the line
// you can see (its summary), never with a line inside the hidden body.

test.each(["nested", "flat"] as const)("%s: Backspace after a folded toggle joins its summary, leaving the hidden body and the fold", (lists) => {
  const ed = setup(defineBasicExtension({ lists }), `<ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul><p>y</p>`);
  const toggle = lists === "flat" ? 0 : 1;
  expect(ed.run(toggleFoldAt(toggle))).toBe(true);
  ed.select(ed.view.state.doc.content.size - 2);
  ed.run(deleteBackward);
  expect(ed.doc()).toContain('paragraph("a body")');
  expect(isFolded(ed.view.state, toggle)).toBe(true);
  ed.destroy();
});

test.each(["nested", "flat"] as const)("%s: Delete at the end of a folded summary leaves the hidden body alone", (lists) => {
  const ed = setup(defineBasicExtension({ lists }), `<ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul><p>y</p>`);
  const toggle = lists === "flat" ? 0 : 1;
  expect(ed.run(toggleFoldAt(toggle))).toBe(true);
  ed.select(toggle + 3);
  ed.run(deleteForward);
  expect(ed.doc()).toContain('paragraph("a body")');
  ed.destroy();
});

test("Delete at the end of a folded toggle heading leaves the hidden body alone", () => {
  const ed = setup(defineBasicExtension(), `<div data-node="toggle_heading"><h2>T</h2><p>body</p></div><p>y</p>`);
  expect(ed.run(toggleFoldAt(0))).toBe(true);
  ed.select(3);
  ed.run(deleteForward);
  expect(ed.doc()).toContain('paragraph("body")');
  ed.destroy();
});
