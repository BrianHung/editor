import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { indent } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";

// Tab on an item's line takes the blocks under it along, open toggle or not, as nested lists
// (`sinkListItem`) move an item whole and a page moves a block with its children.

test("control: nested lists, Tab on a toggle's summary takes its body along", () => {
  const ed = setup(basicSetup(), `<ul data-node="toggle_list"><li><p>x</p></li><li><p>tt</p><p>body</p></li></ul>`);
  ed.select(9);
  ed.run(indent);
  expect(ed.doc()).toBe('doc(toggle_list(list_item(paragraph("x"), toggle_list(list_item(paragraph("tt"), paragraph("body"))))))');
  ed.destroy();
});

test("flat lists, Tab on an open toggle's summary takes its body along", () => {
  const ed = setup(flatListSetup(), `<ul><li data-list-kind="toggle"><p>x</p></li><li data-list-kind="toggle"><p>tt</p><p>body</p></li></ul>`);
  ed.select(8);
  ed.run(indent);
  expect(ed.doc()).toBe('doc(list(paragraph("x"), list(paragraph("tt"), paragraph("body"))))');
  ed.destroy();
});
