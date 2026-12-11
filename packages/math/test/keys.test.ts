import { createState, type Extension, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineMath, makeInlineMath } from "../src";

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

const hasMath = (v: EditorView) => {
  let found = false;
  v.state.doc.descendants((node) => void (found ||= node.type.name === "math_inline"));
  return found;
};

test("makeInlineMath moves with bind, and bind([]) takes ⌘⌥E off", () => {
  const moved = mount(union(defineBasicExtension(), defineMath(), makeInlineMath.bind(["Mod-Shift-m"])), "<p>x^2</p>", 1, 4);
  expect(press(moved, "Mod-Alt-e")).toBe(false);
  expect(press(moved, "Mod-Shift-m")).toBe(true);
  expect(hasMath(moved)).toBe(true);
  moved.destroy();
  const off = mount(union(defineBasicExtension(), defineMath(), makeInlineMath.bind([])), "<p>x^2</p>", 1, 4);
  expect(press(off, "Mod-Alt-e")).toBe(false);
  expect(hasMath(off)).toBe(false);
});
