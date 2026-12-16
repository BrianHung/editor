import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineCallout } from "../src/callout";

// `backspaceToParagraph` (block-keys/index.ts:29) only turns a to-do or heading into text when it is
// top-level or in a column. In a callout or quote the first Backspace joins it into the line above at
// once, its kind lost, where on the page (and in Notion's callouts) it first becomes text.
test.each([
  [
    "callout",
    `<aside data-node="callout"><div data-slot="callout-body"><p>a</p><div data-node="checklist_item" data-checked="false"><div data-slot="checklist-text">b</div></div></div></aside>`,
  ],
  ["quote", `<blockquote><p>a</p><div data-node="checklist_item" data-checked="false"><div data-slot="checklist-text">b</div></div></blockquote>`],
])("Backspace at the start of a to-do in a %s makes it text first, as on the page", (_, html) => {
  const ed = setup(union(defineBasicExtension(), defineCallout()), html);
  let b = -1;
  ed.view.state.doc.descendants((n, pos) => {
    if (n.isText && n.text === "b") b = pos;
  });
  ed.view.dispatch(ed.view.state.tr.setSelection(TextSelection.create(ed.view.state.doc, b)));
  ed.press("Backspace");
  expect(ed.view.state.doc.firstChild?.toString()).toMatch(/paragraph\("a"\), paragraph\("b"\)/);
  ed.destroy();
});
