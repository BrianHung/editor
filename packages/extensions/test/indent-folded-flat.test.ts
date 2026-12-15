import { defineBasicExtension } from "@editor-components/basic";
import { indent, outdent } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { toggleFoldAt } from "../src/toggle-list";

// prosemirror-flat-list moves an item's children along only when the item is `collapsed`; folds here
// are the reader's own state, never `collapsed`, so Tab and Shift+Tab on a folded toggle's summary
// move the summary and leave its hidden body behind.

test("Tab on a folded flat toggle takes its body with it", () => {
  const ed = setup(defineBasicExtension({ lists: "flat" }), `<ul><li><p>x</p></li></ul><ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul>`);
  expect(ed.run(toggleFoldAt(5))).toBe(true);
  ed.select(7);
  ed.run(indent);
  expect(ed.doc()).toBe('doc(list(paragraph("x"), list(paragraph("A"), paragraph("a body"))))');
  ed.destroy();
});

test("Shift+Tab on a folded flat toggle takes its body with it", () => {
  const ed = setup(defineBasicExtension({ lists: "flat" }), `<ul><li><p>x</p><ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul></li></ul>`);
  expect(ed.run(toggleFoldAt(4))).toBe(true);
  ed.select(7);
  ed.run(outdent);
  expect(ed.doc()).toBe('doc(list(paragraph("x")), list(paragraph("A"), paragraph("a body")))');
  ed.destroy();
});
