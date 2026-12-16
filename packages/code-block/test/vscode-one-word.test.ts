// @vitest-environment jsdom
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

const vscodePaste = (view: ReturnType<typeof setup>["view"], text: string) => {
  const event = Object.assign(new Event("paste"), {
    clipboardData: { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"typescript"}', "text/plain": text })[t] ?? "" },
  }) as unknown as ClipboardEvent;
  view.pasteText(text, event);
};

// VS Code puts `vscode-editor-data` on the clipboard for every copy, a selected identifier included.
// Pasted mid-sentence, a name copied from the editor splits the paragraph around a one-line code
// block, where it should go in as text (Notion and Slack paste a fragment inline; only lines are code).
test("a name copied from VS Code and pasted mid-sentence stays in the sentence", () => {
  const { view, doc, select } = (current = setup(defineBasicExtension(), "<p>call it now</p>"));
  // Over "it".
  select(6, 8);
  vscodePaste(view, "fetchUser");
  expect(doc()).toBe('doc(paragraph("call fetchUser now"))');
});

test("lines copied from VS Code still paste as a code block", () => {
  const { view, doc, select } = (current = setup(defineBasicExtension(), "<p>call it now</p>"));
  select(6, 8);
  vscodePaste(view, "a();\nb();");
  expect(doc()).toContain('code_block("a();\\nb();")');
});
