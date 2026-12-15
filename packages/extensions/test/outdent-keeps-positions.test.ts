import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import type { Transaction } from "prosemirror-state";
import { expect, test } from "vitest";
import { outdentListItem } from "../src/utils/list";

// Shift+Tab out of a list of another kind splits the list around the item, as turn-into's
// `changeLists` does, rather than rebuild it: a comment, a peer's cursor or a remembered range in the
// items it didn't touch stays where it was.

test("Shift+Tab out of a toggle list keeps positions in the items it didn't touch", () => {
  const ed = setup(defineBasicExtension(), `<ul data-node="toggle_list"><li><p>abc</p><ul><li><p>b</p></li></ul></li><li><p>c</p></li></ul>`);
  // toggle_list 0 > list_item 1 > paragraph 2, "abc" 3..6; the nested "b" at 10.
  let made: Transaction | undefined;
  ed.select(11);
  expect(outdentListItem(ed.view.state, (tr) => (made = tr))).toBe(true);
  expect(made?.doc.toString()).toBe(
    'doc(toggle_list(list_item(paragraph("abc"))), bullet_list(list_item(paragraph("b"))), toggle_list(list_item(paragraph("c"))))',
  );
  // "b" in "abc", untouched, stays where it was.
  expect(made?.mapping.mapResult(4).deleted).toBe(false);
  expect(made?.mapping.map(4)).toBe(4);
  ed.destroy();
});
