import { createState, type Extension, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineLinkPopover, editLink, isLinkEditorOpen } from "../src";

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
