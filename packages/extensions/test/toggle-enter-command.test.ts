import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { enter } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";

import { folding } from "../src/folding";

// The toggle's Enter lives in a `handleKeyDown` prop, so only a keydown reaches it: the named
// `enter` command (a button, a host's rebinding, `enter.bind`) runs the list's split instead.

test("`enter` at a toggle heading title's start adds a line", () => {
  // `enter` at the start of a toggle heading's title puts a line above, as the Enter key does
  const ed = setup(basicSetup(), `<div data-node="toggle_heading"><h2>Title</h2><p>body</p></div>`);
  ed.select(2);
  ed.run(enter);
  expect(ed.doc()).toBe('doc(paragraph, toggle_heading(heading("Title"), paragraph("body")))');
  ed.destroy();
});

test("`enter` at a folded summary's end starts a toggle", () => {
  // `enter` at the end of a folded toggle's summary starts the next toggle, keeping the body folded
  const ed = setup(basicSetup(), `<ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul>`);
  expect(ed.run(folding.toggleAt(1))).toBe(true);
  ed.select(4);
  ed.run(enter);
  expect(ed.doc()).toBe('doc(toggle_list(list_item(paragraph("A"), paragraph("a body")), list_item(paragraph)))');
  expect(folding.isFolded(ed.view.state, 1)).toBe(true);
  ed.destroy();
});

test("`enter` on a folded summary folds the new toggle", () => {
  // `enter` at the end of a folded toggle's summary folds the toggle it starts, as the one it came from
  const ed = setup(basicSetup(), `<ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul>`);
  ed.run(folding.toggleAt(1));
  ed.select(4);
  ed.run(enter);
  // The new item comes right after the first, inside the toggle list.
  const second = 1 + ed.view.state.doc.firstChild!.firstChild!.nodeSize;
  expect(folding.isFolded(ed.view.state, second)).toBe(true);
  ed.destroy();
});

test("`enter` on a folded flat summary folds the new toggle", () => {
  // `enter` at the end of a folded flat-list toggle's summary folds the toggle it starts
  const ed = setup(flatListSetup(), `<ul><li data-list-kind="toggle"><p>A</p><p>a body</p></li></ul>`);
  ed.run(folding.toggleAt(0));
  ed.select(3);
  ed.run(enter);
  const second = ed.view.state.doc.firstChild!.nodeSize;
  expect(ed.doc()).toMatch(/list\(paragraph\("A"\), paragraph\("a body"\)\), list\(paragraph\)/);
  expect(folding.isFolded(ed.view.state, second)).toBe(true);
  ed.destroy();
});
