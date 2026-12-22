import { stateOf } from "@editor-components/test-utils";
import { Command, createState, type Extension, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { linkPopover, linkPopoverOf } from "../src";

/** Press a key as ProseMirror names it (`Mod-Shift-h`; Mod is Ctrl here); whether a binding took it. */
function press(view: EditorView, combo: string) {
  const parts = combo.split(/-(?!$)/);
  const key = parts.pop() ?? combo;
  const event = new KeyboardEvent("keydown", {
    key,
    ctrlKey: parts.includes("Mod"),
    shiftKey: parts.includes("Shift"),
    altKey: parts.includes("Alt"),
    cancelable: true,
  });
  return !!view.someProp("handleKeyDown", (f) => f(view, event));
}

let view: EditorView | undefined;
afterEach(() => view?.destroy());
function mount(extension: Extension, html: string, from: number, to = from) {
  const state = createState(extension, { content: html });
  view = new EditorView(document.createElement("div"), { state: state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to))) });
  return view;
}

test("linkPopover.edit moves with bind, and bind([]) takes ⌘K off", () => {
  const moved = mount(union(basicSetup(), linkPopover(), linkPopover.edit.keys(["Mod-Shift-k"])), "<p>hello</p>", 1, 6);
  expect(press(moved, "Mod-k")).toBe(false);
  expect(linkPopover.isEditorOpen(moved.state)).toBe(false);
  expect(press(moved, "Mod-Shift-k")).toBe(true);
  expect(linkPopover.isEditorOpen(moved.state)).toBe(true);
  moved.destroy();
  const off = mount(union(basicSetup(), linkPopover(), linkPopover.edit.keys([])), "<p>hello</p>", 1, 6);
  expect(press(off, "Mod-k")).toBe(false);
  expect(linkPopover.isEditorOpen(off.state)).toBe(false);
});

test("open and close in one sequence leave it closed", () => {
  // each of a transaction's effects is read, in order: the editor opened and closed in one sequence is closed, and the link it dismissed no longer is
  const extension = union(basicSetup(), linkPopover());
  const state = stateOf(extension, ({ a, doc, p }) => doc(p("read the ", a({ href: "https://a.com" }, "guide"))));
  const at = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 12)));
  let current = at;
  const run = (command: Command) => command(current, (tr) => (current = current.apply(tr)));
  run(linkPopover.close);
  expect(linkPopoverOf(current)).toEqual({ editing: false, dismissed: true });
  run(Command.sequence(linkPopover.openEditor, linkPopover.closeEditor));
  expect(linkPopoverOf(current)).toEqual({ editing: false, dismissed: false });
  run(Command.sequence(linkPopover.close, linkPopover.openEditor));
  expect(linkPopoverOf(current)).toEqual({ editing: true, dismissed: false });
});

test("two editors keep their own link editor", () => {
  const extension = union(basicSetup(), linkPopover());
  const content = '<p>read the <a href="https://a.com">guide</a></p>';
  const a = new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  const b = new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  a.dispatch(a.state.tr.setSelection(TextSelection.create(a.state.doc, 12)));
  linkPopover.openEditor(a.state, a.dispatch);
  expect([linkPopover.isEditorOpen(a.state), linkPopover.isEditorOpen(b.state)]).toEqual([true, false]);
  a.destroy();
  b.destroy();
});
