import { defineBasicExtension } from "@editor-components/basic";
import { enter, indent } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import type { EditorState } from "prosemirror-state";
import { expect, test } from "vitest";
import { isFolded, toggleFoldAt } from "../src/toggle-list";

// fold.ts `reveal` unfolds a toggle the cursor is in, below its summary, but runs only when a
// transaction *sets* the selection (`tr.selectionSet`). An edit that carries the cursor into a fold
// by mapping (Tab moves the line under a folded toggle; Enter splits a folded toggle heading's
// heading) leaves the cursor, and what is typed next, hidden.

/** Whether the cursor is somewhere a fold hides: below the summary of a folded toggle. */
function hidden(state: EditorState) {
  const { $head } = state.selection;
  for (let d = $head.depth - 1; d > 0; d--) if ($head.index(d) > 0 && isFolded(state, $head.before(d))) return true;
  return false;
}

test.each([
  ["nested", `<ul data-node="toggle_list"><li><p>A</p><p>a</p></li><li><p>B</p></li></ul>`, 1, 10],
  ["flat", `<ul><li data-list-kind="toggle"><p>A</p><p>a</p></li><li data-list-kind="toggle"><p>B</p></li></ul>`, 0, 10],
] as const)("%s: Tab on the line after a folded toggle doesn't leave the cursor hidden in it", (lists, html, toggle, cursor) => {
  const ed = setup(defineBasicExtension({ lists }), html);
  expect(ed.run(toggleFoldAt(toggle))).toBe(true);
  ed.select(cursor);
  expect(ed.view.state.selection.$from.parent.textContent).toBe("B");
  expect(ed.run(indent)).toBe(true);
  // B is now in A's body, under its summary.
  expect(ed.view.state.selection.$from.parent.textContent).toBe("B");
  expect(hidden(ed.view.state)).toBe(false);
  ed.destroy();
});

test("Enter in the middle of a folded toggle heading's heading starts a line after it, not in its hidden body", () => {
  const ed = setup(defineBasicExtension(), `<div data-node="toggle_heading"><h1>AB</h1><p>body</p></div>`);
  expect(ed.run(toggleFoldAt(0))).toBe(true);
  ed.select(3);
  ed.run(enter);
  expect(ed.doc()).toBe('doc(toggle_heading(heading("A"), paragraph("body")), paragraph("B"))');
  expect(isFolded(ed.view.state, 0)).toBe(true);
  expect(hidden(ed.view.state)).toBe(false);
  ed.destroy();
});
