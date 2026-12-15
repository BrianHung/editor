import { defineBasicExtension } from "@editor-components/basic";
import { enter } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { isFolded, toggleFoldAt } from "../src/toggle-list";

// fold.ts: "A folded toggle reads as its summary". Enter at the *end* of a folded summary starts the
// next toggle after it, its body staying folded (`enterAtSummaryEnd`). Enter in the *middle* falls
// through to the list's split, which takes the hidden body along into the new item: the fold stays
// on the first half, now with nothing under it, and the body shows under the second, open.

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
