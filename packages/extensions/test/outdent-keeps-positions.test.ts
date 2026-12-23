import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import type { Transaction } from "prosemirror-state";
import { expect, test } from "vitest";
import { outdentListItem } from "../src/list/shared";

// Shift+Tab out of a list of another kind splits the list around the item, as turn-into's
// `changeLists` does, rather than rebuild it: a comment, a peer's cursor or a remembered range in the
// items it didn't touch stays where it was.

test("Shift+Tab out of a toggle keeps untouched positions", () => {
  const extension = basicSetup();
  const { doc, p, li, ul, toggle_list } = tagged<"toggle_list">(extension);
  // toggle_list 0 > list_item 1 > paragraph 2, "abc" 3..6; the nested "b" at 10.
  const ed = setup(extension, doc(toggle_list(li(p("abc"), ul(li(p("b<a>")))), li(p("c")))));
  let made: Transaction | undefined;
  expect(outdentListItem(ed.view.state, (tr) => (made = tr))).toBe(true);
  expect(made?.doc.toString()).toBe(
    'doc(toggle_list(list_item(paragraph("abc"))), bullet_list(list_item(paragraph("b"))), toggle_list(list_item(paragraph("c"))))',
  );
  // "b" in "abc", untouched, stays where it was.
  expect(made?.mapping.mapResult(4).deleted).toBe(false);
  expect(made?.mapping.map(4)).toBe(4);
  ed.destroy();
});
