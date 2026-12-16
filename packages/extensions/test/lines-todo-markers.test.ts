import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { clipboardText } from "../src/clipboard/copy";

// `lines()` (clipboard/copy.ts:120) gives a flat list's to-do the bullet's "- " and a to-do block no
// marker at all, so the same two to-dos copy as different text in the two list models, and neither
// says which is ticked. Markdown's own copy writes `- [x] `.
test.each(["nested", "flat"] as const)("copied as lines, to-dos keep their boxes (%s lists)", (lists) => {
  const ed = setup(
    defineBasicExtension({ lists, clipboard: { plainText: "lines" } }),
    `<ul><li><input type="checkbox" checked> done</li><li><input type="checkbox"> todo</li></ul>`,
  );
  const { doc } = ed.view.state;
  expect(clipboardText(doc.slice(0, doc.content.size), "lines", doc.resolve(0))).toBe("- [x] done\n- [ ] todo");
  ed.destroy();
});

// Part of one block is its words alone, even where the block (a to-do) is a textblock that takes a marker whole.
test("a word copied from a to-do is the word alone", () => {
  const ed = setup(
    defineBasicExtension({ clipboard: { plainText: "lines" } }),
    `<div data-node="checklist_item" data-checked="false"><span data-slot="checklist-text">Buy milk</span></div>`,
  );
  ed.select(5, 9);
  const { selection } = ed.view.state;
  expect(clipboardText(selection.content(), "lines", selection.$from)).toBe("milk");
  ed.destroy();
});
