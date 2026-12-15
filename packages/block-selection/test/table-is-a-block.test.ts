import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineTable } from "@editor-components/table";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineBlockSelection, isBlockSelection } from "../src";

const extension = union(defineBasicExtension(), defineTable(), defineBlockSelection({ marquee: false }));
let ed: ReturnType<typeof setup> | undefined;
afterEach(() => ed?.destroy());

// A table's rows and cells move as lines, but the table itself is a block: ↑/↓ over selected blocks
// go past it, and Shift-↑/↓ grow over it.
test("↓ and Shift-↑ over selected blocks treat a table as a block", () => {
  ed = setup(extension, "<p>A</p><table><tr><td>a</td><td>b</td></tr></table><p>C</p>");
  const { view, press, select } = ed;
  const texts = () => (isBlockSelection(view.state.selection) ? view.state.selection.blocks.map((b) => b.node.textContent) : null);
  select(1);
  press("Escape");
  expect(texts()).toEqual(["A"]);
  press("ArrowDown");
  expect(texts()).toEqual(["ab"]);

  select(view.state.doc.content.size - 2);
  press("Escape");
  press("Shift-ArrowUp");
  expect(texts()).toEqual(["ab", "C"]);
});
