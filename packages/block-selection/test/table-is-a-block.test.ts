import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineTable } from "@editor-components/table";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineBlockSelection, isBlockSelection } from "../src";

const extension = union(defineBasicExtension(), defineTable(), defineBlockSelection({ marquee: false }));
let ed: ReturnType<typeof setup> | undefined;
afterEach(() => ed?.destroy());

// block-actions' `isFixed` means a table's rows and cells ("they move as lines"), but tests
// `tableRole != null`, which a table itself has ("table"). So a table counts as fixed, like a
// page's title: ↑/↓ over selected blocks stop at it, and Shift-↑/↓ can't grow past it.
test("↓ and Shift-↑ over selected blocks treat a table as a block", () => {
  ed = setup(extension, "<p>A</p><table><tr><td>a</td><td>b</td></tr></table><p>C</p>");
  const { view, press, select } = ed;
  const texts = () => (isBlockSelection(view.state.selection) ? view.state.selection.blocks.map((b) => b.node.textContent) : null);
  select(1);
  press("Escape");
  expect(texts()).toEqual(["A"]);
  press("ArrowDown");
  // Actual: ["A"], the selection doesn't move.
  expect(texts()).toEqual(["ab"]);

  select(view.state.doc.content.size - 2);
  press("Escape");
  press("Shift-ArrowUp");
  // Actual: ["C"].
  expect(texts()).toEqual(["ab", "C"]);
});
