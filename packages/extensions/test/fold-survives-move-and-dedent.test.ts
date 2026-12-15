import { defineBasicExtension } from "@editor-components/basic";
import { outdent } from "@editor-components/core";
// moveBlock moves the neighbour (fold-keeping for the moved blocks), so a folded toggle that is the
// neighbour is deleted and inserted again and its fold dropped; outdentListItem's keepListKind
// replaces the whole list, dropping folds in it.
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { moveBlockDown, moveBlockUp } from "../src/block-actions";
import { isFolded, toggleFoldAt } from "../src/toggle-list";

const folded = (state: Parameters<typeof isFolded>[0]) => {
  const out: number[] = [];
  state.doc.descendants((_, pos) => void (isFolded(state, pos) && out.push(pos)));
  return out;
};

test.each(["nested", "flat"] as const)("%s: moving a paragraph up past a folded toggle keeps that toggle folded", (lists) => {
  const ed = setup(defineBasicExtension({ lists }), `<ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul><p>y</p>`);
  const toggle = lists === "flat" ? 0 : 1;
  expect(ed.run(toggleFoldAt(toggle))).toBe(true);
  const y = ed.view.state.doc.content.size - 2;
  ed.select(y);
  expect(ed.run(moveBlockUp)).toBe(true);
  expect(ed.doc().startsWith('doc(paragraph("y")')).toBe(true);
  expect(folded(ed.view.state)).toHaveLength(1);
  ed.destroy();
});

test.each(["nested", "flat"] as const)("%s: moving a paragraph down past a folded toggle keeps that toggle folded", (lists) => {
  const ed = setup(defineBasicExtension({ lists }), `<p>y</p><ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul>`);
  const toggle = lists === "flat" ? 3 : 4;
  expect(ed.run(toggleFoldAt(toggle))).toBe(true);
  ed.select(1);
  expect(ed.run(moveBlockDown)).toBe(true);
  expect(folded(ed.view.state)).toHaveLength(1);
  ed.destroy();
});

test("nested: Shift+Tab on a folded toggle item nested in a bullet keeps it folded", () => {
  const ed = setup(defineBasicExtension(), `<ul><li><p>x</p><ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul></li></ul>`);
  // doc > bullet_list(0) > list_item(1) > paragraph x (2..5) > toggle_list(5) > list_item(6)
  expect(ed.run(toggleFoldAt(6))).toBe(true);
  ed.select(8);
  expect(ed.run(outdent)).toBe(true);
  expect(ed.doc()).toContain('toggle_list(list_item(paragraph("A"), paragraph("a body")))');
  expect(folded(ed.view.state)).toHaveLength(1);
  ed.destroy();
});
