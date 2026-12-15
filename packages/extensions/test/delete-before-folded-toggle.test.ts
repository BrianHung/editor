import { defineBasicExtension } from "@editor-components/basic";
import { deleteForward } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { isFolded, toggleFoldAt } from "../src/toggle-list";

// A folded toggle reads as its summary: what is next to it joins the summary, never a line folded
// away. Delete at the end of the block before one selects it, as ProseMirror selects a block it
// can't join into, rather than lift the summary out and show the first line folded under it.

const folded = (state: Parameters<typeof isFolded>[0]) => {
  const out: number[] = [];
  state.doc.descendants((_, pos) => void (isFolded(state, pos) && out.push(pos)));
  return out;
};

test.each([
  ["nested", `<p>a</p><ul data-node="toggle_list"><li><p>A</p><p>body</p></li></ul>`, 4],
  ["flat", `<p>a</p><ul><li data-list-kind="toggle"><p>A</p><p>body</p></li></ul>`, 3],
] as const)("%s: Delete before a folded toggle leaves its hidden body hidden", (lists, html, toggle) => {
  const ed = setup(defineBasicExtension({ lists }), html);
  expect(ed.run(toggleFoldAt(toggle))).toBe(true);
  ed.select(2);
  ed.run(deleteForward);
  expect(ed.doc()).toContain('paragraph("A"), paragraph("body")');
  expect(folded(ed.view.state)).toHaveLength(1);
  ed.destroy();
});
