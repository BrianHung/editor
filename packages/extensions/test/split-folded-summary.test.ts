import { defineBasicExtension } from "@editor-components/basic";
import { enter } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { isFolded, toggleFoldAt } from "../src/toggle-list";

// A folded toggle reads as its summary: Enter in the middle of it starts the next toggle after it
// with the summary's tail, the body staying folded under the first half, as Enter at its end does.

const folds = (state: Parameters<typeof isFolded>[0]) => {
  const out: number[] = [];
  state.doc.descendants((_, pos) => void (isFolded(state, pos) && out.push(pos)));
  return out;
};

test.each([
  [
    "nested",
    `<ul data-node="toggle_list"><li><p>AB</p><p>body</p></li></ul>`,
    1,
    4,
    'doc(toggle_list(list_item(paragraph("A"), paragraph("body")), list_item(paragraph("B"))))',
  ],
  ["flat", `<ul><li data-list-kind="toggle"><p>AB</p><p>body</p></li></ul>`, 0, 3, 'doc(list(paragraph("A"), paragraph("body")), list(paragraph("B")))'],
] as const)("%s: Enter in the middle of a folded summary keeps the body folded under it", (lists, html, toggle, cursor, expected) => {
  const ed = setup(defineBasicExtension({ lists }), html);
  expect(ed.run(toggleFoldAt(toggle))).toBe(true);
  ed.select(cursor);
  ed.run(enter);
  expect(ed.doc()).toBe(expected);
  expect(folds(ed.view.state)).toEqual([toggle]);
  ed.destroy();
});

// Enter over selected text replaces it, as ProseMirror's own Enter does: in a summary it does what
// Enter does at the caret the deletion leaves, so the body stays folded under the summary.
const toggles = {
  nested: [`<ul data-node="toggle_list"><li><p>ABCD</p><p>body</p></li></ul>`, 1, 3],
  flat: [`<ul><li data-list-kind="toggle"><p>ABCD</p><p>body</p></li></ul>`, 0, 2],
  heading: [`<div data-node="toggle_heading"><h2>ABCD</h2><p>body</p></div>`, 0, 2],
} as const;
const ranges = { "to the end": [2, 4], "from the start": [0, 2], "in the middle": [1, 3] } as const;

test.each(Object.entries(toggles).flatMap(([kind, toggle]) => Object.entries(ranges).map(([where, range]) => [kind, where, toggle, range] as const)))(
  "%s: Enter over selected summary text %s is Enter at the caret its deletion leaves",
  (kind, _where, [html, toggle, text], [from, to]) => {
    const run = (deleteFirst: boolean) => {
      const ed = setup(defineBasicExtension({ lists: kind === "flat" ? "flat" : "nested" }), html);
      ed.run(toggleFoldAt(toggle));
      ed.select(text + from, text + to);
      if (deleteFirst) ed.view.dispatch(ed.view.state.tr.deleteSelection());
      ed.run(enter);
      const out = { doc: ed.doc(), folds: folds(ed.view.state), selection: ed.view.state.selection.toJSON() };
      ed.destroy();
      return out;
    };
    const replaced = run(false);
    expect(replaced).toEqual(run(true));
    expect(replaced.doc).toContain('"body"');
    expect(replaced.folds.length).toBeGreaterThan(0);
  },
);
