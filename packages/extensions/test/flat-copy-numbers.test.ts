import { defineDoc } from "../src/doc";
import { defineText } from "../src/text";
import { defineParagraph } from "../src/paragraph";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { defineClipboard } from "../src/clipboard";
import { clipboardText } from "../src/clipboard/copy";
import { defineFlatList } from "../src/flat-list";

test("part of a flat numbered list counts from the first item copied, as a nested one does", () => {
  const flat = union(defineDoc(), defineText(), defineParagraph(), defineFlatList(), defineClipboard({ plainText: "lines" }));
  const ed = setup(flat, "<ol><li><p>one</p></li><li><p>two</p></li><li><p>three</p></li><li><p>four</p></li></ol>");
  // From inside "three" to inside "four".
  let from = 0;
  let to = 0;
  ed.view.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === "three") from = pos;
    if (node.isText && node.text === "four") to = pos + 2;
  });
  ed.select(from, to);
  const { selection } = ed.view.state;
  expect(clipboardText(selection.content(), "lines", selection.$from)).toBe("3. three\n4. fo");
  ed.destroy();
});
