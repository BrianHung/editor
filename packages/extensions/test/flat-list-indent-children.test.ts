import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { indent } from "@editor-components/core";
import { setup, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";

// Tab on an item's line takes the blocks under it along, open toggle or not, as nested lists
// (`sinkListItem`) move an item whole and a page moves a block with its children.

test("control: nested lists, Tab on a summary takes its body", () => {
  const extension = basicSetup();
  const { doc, p, li, toggle_list } = tagged<"toggle_list">(extension);
  const ed = setup(extension, doc(toggle_list(li(p("x")), li(p("tt<a>"), p("body")))));
  ed.run(indent);
  expect(ed.doc()).toBe('doc(toggle_list(list_item(paragraph("x"), toggle_list(list_item(paragraph("tt"), paragraph("body"))))))');
  ed.destroy();
});

test("flat lists, Tab on an open summary takes its body", () => {
  const extension = flatListSetup();
  const { doc, p, list } = tagged<"list">(extension);
  const ed = setup(extension, doc(list({ kind: "toggle" }, p("x")), list({ kind: "toggle" }, p("tt<a>"), p("body"))));
  ed.run(indent);
  expect(ed.doc()).toBe('doc(list(paragraph("x"), list(paragraph("tt"), paragraph("body"))))');
  ed.destroy();
});
