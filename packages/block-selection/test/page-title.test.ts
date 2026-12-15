import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { definePageTitle } from "@editor-components/page";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { BlockSelection, defineBlockSelection, isBlockSelection } from "../src";

const base = union(defineBasicExtension(), defineBlockSelection({ marquee: false }));
const titled = union(definePageTitle(), base);

test("⌘A twice on a page selects the blocks, not the title", () => {
  const { view, press } = setup(titled, "<h1 data-node=title>Plan</h1><p>one</p><p>two</p>");
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 7, 10)));
  press("Mod-a");
  press("Mod-a");
  const sel = view.state.selection;
  expect(isBlockSelection(sel) && sel.blocks.map((b) => b.node.type.name)).toEqual(["paragraph", "paragraph"]);
  press("Backspace");
  expect(view.state.doc.firstChild?.textContent).toBe("Plan");
});

test("↑ from the first block below a title doesn't select the title", () => {
  const { view, press } = setup(titled, "<h1 data-node=title>Plan</h1><p>one</p><p>two</p>");
  view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, 6)));
  press("ArrowUp");
  const sel = view.state.selection;
  expect(isBlockSelection(sel) && sel.blocks.map((b) => b.node.type.name)).toEqual(["paragraph"]);
  press("Shift-ArrowUp");
  const grown = view.state.selection;
  expect(isBlockSelection(grown) && grown.blocks.map((b) => b.node.type.name)).toEqual(["paragraph"]);
});
