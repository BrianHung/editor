import { createState, type Extension, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { blockHandleOf, defineBlockHandle, showBlockMenu } from "../src";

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

test("showBlockMenu moves with bind, and bind([]) takes ⌘/ off", () => {
  const moved = mount(union(defineBasicExtension(), defineBlockHandle(), showBlockMenu.bind(["Mod-j"])), "<p>one</p>", 2);
  expect(press(moved, "Mod-/")).toBe(false);
  expect(press(moved, "Mod-j")).toBe(true);
  expect(blockHandleOf(moved.state)?.menu).toBe("keyboard");
  moved.destroy();
  const off = mount(union(defineBasicExtension(), defineBlockHandle(), showBlockMenu.bind([])), "<p>one</p>", 2);
  expect(press(off, "Mod-/")).toBe(false);
  expect(blockHandleOf(off.state)?.menu).toBeFalsy();
});
