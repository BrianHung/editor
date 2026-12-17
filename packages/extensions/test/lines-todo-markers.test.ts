import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { checklist } from "../src/checklist";
import { clipboard } from "../src/clipboard";
import { clipboardText } from "../src/clipboard/copy";
import { doc } from "../src/doc";
import { flatList } from "../src/flat-list";
import { list } from "../src/list";
import { paragraph } from "../src/paragraph";

// `lines()` (clipboard/copy.ts:120) gives a flat list's to-do the bullet's "- " and a to-do block no
// marker at all, so the same two to-dos copy as different text in the two list models, and neither
// says which is ticked. Markdown's own copy writes `- [x] `.
test.each([
  ["nested", union(list(), checklist())],
  ["flat", flatList()],
])("copied as lines, to-dos keep their boxes (%s lists)", (_name, lists) => {
  const ed = setup(
    union(doc(), paragraph(), lists, clipboard({ plainText: "lines" })),
    `<ul><li><input type="checkbox" checked> done</li><li><input type="checkbox"> todo</li></ul>`,
  );
  const page = ed.view.state.doc;
  expect(clipboardText(page.slice(0, page.content.size), "lines", page.resolve(0))).toBe("- [x] done\n- [ ] todo");
  ed.destroy();
});

// Part of one block is its words alone, even where the block (a to-do) is a textblock that takes a marker whole.
test("a word copied from a to-do is the word alone", () => {
  const ed = setup(
    union(doc(), paragraph(), checklist(), clipboard({ plainText: "lines" })),
    `<div data-node="checklist_item" data-checked="false"><span data-slot="checklist-text">Buy milk</span></div>`,
  );
  ed.select(5, 9);
  const { selection } = ed.view.state;
  expect(clipboardText(selection.content(), "lines", selection.$from)).toBe("milk");
  ed.destroy();
});
