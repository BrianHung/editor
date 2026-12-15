import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { isFolded, toggleFoldAt } from "@editor-components/extensions/toggle-list";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineBlockSelection, isBlockSelection } from "../src";

const extension = union(defineBasicExtension(), defineBlockSelection({ marquee: false }));
let ed: ReturnType<typeof setup> | undefined;
afterEach(() => ed?.destroy());

// Growing up past a folded toggle takes it whole (lastShownIn stops at a fold). Shrinking back
// retraces in reading order with nextInOrder, which steps into the folded toggle's hidden body, so
// the selection becomes the hidden lines and the block below: Delete would erase lines nobody sees.
test("Shift-↓ shrinking back over a folded toggle never selects its hidden lines", () => {
  ed = setup(extension, "<p>A</p><ul data-node='toggle_list'><li><p>S</p><p>hidden</p></li></ul><p>C</p>");
  const { view, run, press, select } = ed;
  run(toggleFoldAt(4));
  const c = view.state.doc.content.size - 2;
  select(c);
  press("Escape");
  press("Shift-ArrowUp");
  press("Shift-ArrowUp");
  const texts = () => (isBlockSelection(view.state.selection) ? view.state.selection.blocks.map((b) => b.node.textContent) : null);
  expect(texts()).toEqual(["A", "Shidden", "C"]);
  press("Shift-ArrowDown");
  expect(texts()).toEqual(["Shidden", "C"]);
  press("Shift-ArrowDown");
  // The toggle stays folded, so what is selected is out of sight, and Delete erases it.
  expect(isFolded(view.state, 4)).toBe(true);
  // Back to the block it started from; actual: ["hidden", "C"].
  expect(texts()).toEqual(["C"]);
});
