import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { moveBlockDown, moveBlockUp } from "../src/block-actions";
import { isFolded, toggleFoldAt } from "../src/toggle-list";

const folded = (state: Parameters<typeof isFolded>[0]) => {
  const out: number[] = [];
  state.doc.descendants((_, pos) => void (isFolded(state, pos) && out.push(pos)));
  return out;
};

// The moved blocks are deleted and inserted again, so the fold's position is deleted with them.
test.each(["nested", "flat"] as const)("%s: a folded toggle moved with ⌘⇧↓ and ⌘⇧↑ stays folded", (lists) => {
  const ed = setup(defineBasicExtension({ lists }), `<p>x</p><ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul><p>y</p>`);
  const toggle = lists === "flat" ? 3 : 4;
  expect(ed.run(toggleFoldAt(toggle))).toBe(true);
  ed.select(toggle + 3);
  ed.run(moveBlockDown);
  expect(ed.doc()).toContain('paragraph("y"), ');
  expect(folded(ed.view.state)).toHaveLength(1);
  ed.run(moveBlockUp);
  expect(folded(ed.view.state)).toEqual([toggle]);
  ed.destroy();
});
