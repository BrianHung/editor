import { createState, type Extension, union } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { backgroundOf, toggleHighlight } from "../src/color";
import { defineBasicExtension } from "@editor-components/basic";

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

test("toggleHighlight moves with bind, and bind([]) takes ⌘⇧H off; the background is still defineColor's", () => {
  const moved = mount(union(defineBasicExtension({ color: { highlight: "green" } }), toggleHighlight.bind(["Mod-Alt-h"])), "<p>hello</p>", 1, 6);
  expect(press(moved, "Mod-Shift-h")).toBe(false);
  expect(press(moved, "Mod-Alt-h")).toBe(true);
  expect(backgroundOf(moved.state)).toBe("green");
  moved.destroy();
  const off = mount(union(defineBasicExtension(), toggleHighlight.bind([])), "<p>hello</p>", 1, 6);
  expect(press(off, "Mod-Shift-h")).toBe(false);
  expect(backgroundOf(off.state)).toBe(null);
});
