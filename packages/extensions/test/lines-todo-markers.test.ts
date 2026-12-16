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
