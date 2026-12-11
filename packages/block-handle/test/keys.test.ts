import { addEffects, createState, dispatchTransaction, type Extension, remote, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { blockHandleOf, blockHoverOf, defineBlockHandle, hideBlockHandle, showBlockMenu } from "../src";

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
  view = new EditorView(document.createElement("div"), {
    state: state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to))),
    dispatchTransaction,
  });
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

test("the hovered block is kept outside the state: setting it makes no transaction; another peer's edit moves it, typing clears it, and hideBlockHandle hides it", () => {
  const view = mount(union(defineBasicExtension(), defineBlockHandle()), "<p>one</p><p>two</p>", 2);
  const hover = blockHoverOf(view);
  let transactions = 0;
  view.setProps({
    dispatchTransaction: (tr) => {
      transactions++;
      dispatchTransaction.call(view, tr);
    },
  });
  hover.set(5);
  expect(transactions).toBe(0);
  expect(blockHoverOf(view)).toBe(hover);
  // Another peer puts a block above it.
  view.dispatch(addEffects(view.state.tr.insert(0, view.state.schema.nodes.paragraph!.create(null, view.state.schema.text("zero"))), remote.of(true)));
  expect(hover.get()).toBe(11);
  expect(hideBlockHandle(view.state, undefined, view)).toBe(true);
  expect(hideBlockHandle(view.state)).toBe(false);
  hover.set(11);
  view.dispatch(view.state.tr.insertText("x", 2));
  expect(hover.get()).toBe(null);
  expect(hideBlockHandle(view.state, view.dispatch, view)).toBe(false);
  hover.set(0);
  hideBlockHandle(view.state, view.dispatch, view);
  expect(hover.get()).toBe(null);
});
