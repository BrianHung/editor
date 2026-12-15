// @vitest-environment jsdom
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";

// The paste checks that a code block could *replace* the cursor's paragraph. A list item's first
// child must be a paragraph, so code from VS Code pasted in a list item falls through to the
// default paste and comes in as paragraphs, its language lost, though the item can hold a code
// block after its first paragraph (where `replaceSelectionWith` would put it).
test("code copied from VS Code and pasted in a list item comes in as a code block", () => {
  const { view, doc, destroy } = setup(defineBasicExtension(), "<ul><li><p>item</p></li></ul>");
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5)));
  const text = "const a = 1;\n  b";
  const event = Object.assign(new Event("paste"), {
    clipboardData: { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"typescript"}', "text/plain": text })[t] ?? "" },
  }) as unknown as ClipboardEvent;
  view.pasteText(text, event);
  expect(doc()).toContain('code_block("const a = 1;\\n  b")');
  destroy();
});
