import { createState, dispatchTransaction, type Extension, onEffect, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineBubbleMenu, focusToolbar, toolbarFocusRequested } from "../src";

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
/** How many times the toolbar was asked for focus, as `useBubbleMenu` hears it. */
let requested = 0;
afterEach(() => view?.destroy());
function mount(extension: Extension, html: string, from: number, to = from) {
  requested = 0;
  const heard = onEffect(toolbarFocusRequested, () => requested++);
  const state = createState(union(extension, heard), { content: html });
  view = new EditorView(document.createElement("div"), {
    state: state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to))),
    dispatchTransaction,
  });
  return view;
}

const requests = () => requested;

test("focusToolbar moves with bind, and aria-keyshortcuts names the key it is bound to", () => {
  const moved = mount(union(defineBasicExtension(), defineBubbleMenu(), focusToolbar.bind(["Mod-Shift-y"])), "<p>hello</p>", 1, 6);
  expect(moved.dom.getAttribute("aria-keyshortcuts")).toBe("Control+Shift+Y");
  expect(press(moved, "Alt-F10")).toBe(false);
  expect(press(moved, "Mod-Shift-y")).toBe(true);
  expect(requests()).toBe(1);
  moved.destroy();
  // Unbound, no key moves focus there and the editable names none.
  const off = mount(union(defineBasicExtension(), defineBubbleMenu(), focusToolbar.bind([])), "<p>hello</p>", 1, 6);
  expect(press(off, "Alt-F10")).toBe(false);
  expect(off.dom.hasAttribute("aria-keyshortcuts")).toBe(false);
  expect(requests()).toBe(0);
});
