import { createState, type Extension, sequence, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { type Command, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { closeLinkEditor, closeLinkPopover, defineLinkPopover, editLink, isLinkEditorOpen, linkPopoverOf, openLinkEditor } from "../src";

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

test("editLink moves with bind, and bind([]) takes ⌘K off", () => {
  const moved = mount(union(defineBasicExtension(), defineLinkPopover(), editLink.bind(["Mod-Shift-k"])), "<p>hello</p>", 1, 6);
  expect(press(moved, "Mod-k")).toBe(false);
  expect(isLinkEditorOpen(moved.state)).toBe(false);
  expect(press(moved, "Mod-Shift-k")).toBe(true);
  expect(isLinkEditorOpen(moved.state)).toBe(true);
  moved.destroy();
  const off = mount(union(defineBasicExtension(), defineLinkPopover(), editLink.bind([])), "<p>hello</p>", 1, 6);
  expect(press(off, "Mod-k")).toBe(false);
  expect(isLinkEditorOpen(off.state)).toBe(false);
});

test("each of a transaction's effects is read, in order: the editor opened and closed in one sequence is closed, and the link it dismissed no longer is", () => {
  const extension = union(defineBasicExtension(), defineLinkPopover());
  const state = createState(extension, { content: '<p>read the <a href="https://a.com">guide</a></p>' });
  const at = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 12)));
  let current = at;
  const run = (command: Command) => command(current, (tr) => (current = current.apply(tr)));
  run(closeLinkPopover);
  expect(linkPopoverOf(current)).toEqual({ editing: false, dismissed: true });
  run(sequence(openLinkEditor, closeLinkEditor));
  expect(linkPopoverOf(current)).toEqual({ editing: false, dismissed: false });
  run(sequence(closeLinkPopover, openLinkEditor));
  expect(linkPopoverOf(current)).toEqual({ editing: true, dismissed: false });
});

test("two editors from one extension each keep their own link editor", () => {
  const extension = union(defineBasicExtension(), defineLinkPopover());
  const content = '<p>read the <a href="https://a.com">guide</a></p>';
  const a = new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  const b = new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  a.dispatch(a.state.tr.setSelection(TextSelection.create(a.state.doc, 12)));
  openLinkEditor(a.state, a.dispatch);
  expect([isLinkEditorOpen(a.state), isLinkEditorOpen(b.state)]).toEqual([true, false]);
  a.destroy();
  b.destroy();
});
