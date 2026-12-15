import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { definePageTitle } from "@editor-components/page";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { BlockSelection, defineBlockSelection, isBlockSelection } from "../src";

const titled = union(definePageTitle(), defineBasicExtension(), defineBlockSelection({ marquee: false }));
const names = (view: ReturnType<typeof setup>["view"]) => {
  const sel = view.state.selection;
  return isBlockSelection(sel) ? sel.blocks.map((b) => b.node.type.name) : [];
};

test("a drag from the page title into the first block never selects the title, so Backspace keeps it", async () => {
  const { view, press } = setup(titled, "<h1 data-node=title>Plan</h1><p>one</p><p>two</p>");
  // The plugin's own mousedown handler, then the selection the drag leaves, then mouseup.
  view.someProp("handleDOMEvents", (handlers) => handlers.mousedown?.(view, new MouseEvent("mousedown", { button: 0 })));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3, 9)));
  document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve));
  expect(names(view)).not.toContain("title");
  press("Backspace");
  expect(view.state.doc.firstChild?.textContent).toBe("Plan");
});

test("Shift-click on the page title while blocks are selected never selects the title", () => {
  const { view } = setup(titled, "<h1 data-node=title>Plan</h1><p>one</p><p>two</p>");
  view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, 6)));
  // jsdom has no layout: the click lands in the title.
  view.posAtCoords = () => ({ pos: 2, inside: 0, affinity: 1 });
  view.someProp("handleDOMEvents", (handlers) => handlers.mousedown?.(view, new MouseEvent("mousedown", { button: 0, shiftKey: true })));
  expect(names(view)).not.toContain("title");
});
