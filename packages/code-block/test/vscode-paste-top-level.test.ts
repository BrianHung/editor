// @vitest-environment jsdom
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { AllSelection, NodeSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

const vscodePaste = (view: ReturnType<typeof setup>["view"], text: string) => {
  const event = Object.assign(new Event("paste"), {
    clipboardData: { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"typescript"}', "text/plain": text })[t] ?? "" },
  }) as unknown as ClipboardEvent;
  view.pasteText(text, event);
};

// Code from VS Code pasted where the selection doesn't start in a textblock (select all, a selected
// top-level node) has no textblock to stand in for: it replaces the selection.
test("code from VS Code pasted over select-all replaces the document", () => {
  const { view, doc } = (current = setup(defineBasicExtension(), "<p>one</p><p>two</p>"));
  view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
  expect(() => vscodePaste(view, "const a = 1;")).not.toThrow();
  expect(doc()).toContain('code_block("const a = 1;")');
});

test("code from VS Code pasted over a selected divider replaces it", () => {
  const { view, doc } = (current = setup(defineBasicExtension(), "<p>one</p><hr><p>two</p>"));
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 5)));
  expect(() => vscodePaste(view, "const a = 1;")).not.toThrow();
  expect(doc()).toContain('code_block("const a = 1;")');
});
