// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { AllSelection, NodeSelection } from "prosemirror-state";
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

// Code from VS Code pasted where the selection doesn't start in a textblock (select all, a selected
// top-level node) has no textblock to stand in for: it replaces the selection.
test("code pasted over select-all replaces the document", () => {
  const { view, doc } = (current = setup(basicSetup(), b.doc(b.p("one"), b.p("two"))));
  view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
  expect(() => vscodePaste(view, "const a = 1;")).not.toThrow();
  expect(doc()).toContain('code_block("const a = 1;")');
});

test("code pasted over a selected divider replaces it", () => {
  const { view, doc } = (current = setup(basicSetup(), ({ doc, hr, p }) => doc(p("one"), hr(), p("two"))));
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 5)));
  expect(() => vscodePaste(view, "const a = 1;")).not.toThrow();
  expect(doc()).toContain('code_block("const a = 1;")');
});
