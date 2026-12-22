// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";

const b = tagged(basicSetup());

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
test("one word from a code editor pastes inline", () => {
  const { view, doc, select } = (current = setup(basicSetup(), b.doc(b.p("call it now"))));
  // Over "it".
  select(6, 8);
  vscodePaste(view, "fetchUser");
  expect(doc()).toBe('doc(paragraph("call fetchUser now"))');
});

test("lines from a code editor paste as a code block", () => {
  const { view, doc, select } = (current = setup(basicSetup(), b.doc(b.p("call it now"))));
  select(6, 8);
  vscodePaste(view, "a();\nb();");
  expect(doc()).toContain('code_block("a();\\nb();")');
});
