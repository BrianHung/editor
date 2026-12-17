import { createState, Effect, type Extension, onEffect, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { changedMapping, remoteEffect } from "@editor-components/core/internal";

import { basicSetup } from "@editor-components/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { bubbleMenuOf, bubbleMenu, closeBubbleMenu, focusToolbar, toolbarFocusRequested } from "../src";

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

test("focusToolbar rebinds and aria-keyshortcuts follows", () => {
  const moved = mount(union(basicSetup(), bubbleMenu(), focusToolbar.keys(["Mod-Shift-y"])), "<p>hello</p>", 1, 6);
  expect(moved.dom.getAttribute("aria-keyshortcuts")).toBe("Control+Shift+Y");
  expect(press(moved, "Alt-F10")).toBe(false);
  expect(press(moved, "Mod-Shift-y")).toBe(true);
  expect(requests()).toBe(1);
  moved.destroy();
  // Unbound, no key moves focus there and the editable names none.
  const off = mount(union(basicSetup(), bubbleMenu(), focusToolbar.keys([])), "<p>hello</p>", 1, 6);
  expect(press(off, "Alt-F10")).toBe(false);
  expect(off.dom.hasAttribute("aria-keyshortcuts")).toBe(false);
  expect(requests()).toBe(0);
});

test("a dismissed toolbar returns only when the selection moves", () => {
  // a dismissed toolbar stays away through another peer's edit above the selection, and comes back when the selection moves
  const v = mount(union(basicSetup(), bubbleMenu()), "<p>one</p><p>hello</p>", 6, 11);
  closeBubbleMenu(v.state, v.dispatch);
  // A remote edit above it, as steps.
  v.dispatch(Effect.add(v.state.tr.insertText("zero ", 1), remoteEffect.of(true)));
  expect(v.state.doc.textBetween(v.state.selection.from, v.state.selection.to)).toBe("hello");
  expect(bubbleMenuOf(v.state)?.dismissed).not.toBe(null);
  // One written over the whole document, as y-prosemirror writes it, the selection kept in the text.
  const before = v.state;
  const first = before.schema.node("paragraph", null, before.schema.text("first"));
  const all = Effect.add(before.tr.replaceWith(0, before.doc.content.size, before.doc.content.addToStart(first)), remoteEffect.of(true));
  all.setSelection(before.selection.map(all.doc, changedMapping(all)));
  v.dispatch(all);
  expect(v.state.doc.textBetween(v.state.selection.from, v.state.selection.to)).toBe("hello");
  expect(bubbleMenuOf(v.state)?.dismissed).not.toBe(null);
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.selection.from, v.state.selection.from + 2)));
  expect(bubbleMenuOf(v.state)?.dismissed).toBe(null);
});
