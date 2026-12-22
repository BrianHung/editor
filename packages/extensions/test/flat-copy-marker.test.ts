import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { setup, tagged } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { COPIED_FROM } from "../src/clipboard/copy";

// `portable` marks the first element as copied from here, then `flatItemsAsLists` replaces that
// element (a flat list's item) with a new <ul>/<ol> that doesn't carry the mark. The paste then runs
// the Word/Google Docs/Notion clean-ups on this editor's own HTML: `headings` strips bold that
// covers a whole heading.
test("a copy starting with a flat item pastes back the same", () => {
  // a copy that starts with a flat list's item pastes back into the same editor as it was
  const extension = flatListSetup();
  const { doc, list, p, h2, strong } = tagged<"list" | "strong">(extension);
  const ed = setup(extension, doc(list(p("item")), h2(strong("All bold"))));
  const { view } = ed;
  const copied = view.state.doc.slice(0, view.state.doc.content.size);
  const { dom } = view.serializeForClipboard(copied);
  expect(dom.querySelector(`[${COPIED_FROM}]`)).not.toBeNull();
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
  view.pasteHTML(dom.innerHTML, new Event("paste") as ClipboardEvent);
  expect(view.state.doc.lastChild?.toString()).toBe('heading(strong("All bold"))');
  ed.destroy();
});
