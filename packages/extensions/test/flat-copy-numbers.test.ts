import { doc } from "../src/doc";
import { paragraph } from "../src/paragraph";
import { union } from "@editor-components/core";
import { setup, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { clipboard } from "../src/clipboard";
import { clipboardText } from "../src/clipboard/copy";
import { flatList } from "../src/flat-list";

test("a partial flat numbered copy counts from its first item", () => {
  // part of a flat numbered list counts from the first item copied, as a nested one does
  const flat = union(doc(), paragraph(), flatList(), clipboard({ plainText: "lines" }));
  const b = tagged<"list">(flat);
  const item = (text: string) => b.list({ kind: "ordered" }, b.p(text));
  const ed = setup(flat, b.doc(item("one"), item("two"), item("three"), item("four")));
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
