import { stateOf } from "@editor-components/test-utils";
import { Command, createState, StateEffect, type Extension } from "@editor-components/core";
import { dispatchTransaction, remoteEffect } from "@editor-components/core/binding";

import { basicSetup } from "@editor-components/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { blockHandleOf, blockHandle } from "../src";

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
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => {
  view?.destroy();
  vi.useRealTimers();
});
function mount(extension: Extension, html: string, from: number, to = from) {
  const state = createState(extension, { content: html });
  view = new EditorView(document.createElement("div"), {
    state: state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to))),
    dispatchTransaction,
  });
  return view;
}

test("blockHandle.openMenu moves with keys(); keys([]) frees ⌘/", () => {
  const moved = mount([basicSetup(), blockHandle(), blockHandle.openMenu.keys(["Mod-j"])], "<p>one</p>", 2);
  expect(press(moved, "Mod-/")).toBe(false);
  expect(press(moved, "Mod-j")).toBe(true);
  expect(blockHandleOf(moved.state)?.menu).toBe("keyboard");
  moved.destroy();
  const off = mount([basicSetup(), blockHandle(), blockHandle.openMenu.keys([])], "<p>one</p>", 2);
  expect(press(off, "Mod-/")).toBe(false);
  expect(blockHandleOf(off.state)?.menu).toBeFalsy();
});

/** The pointer over the block at `pos`, as the handle's plugin view follows it, a frame later. */
function point(view: EditorView, pos: number) {
  view.posAtCoords = () => ({ pos, inside: -1, affinity: 0 });
  view.dom.dispatchEvent(new MouseEvent("pointermove", { clientX: 1, clientY: 1 }));
  vi.advanceTimersToNextFrame();
}

test("the hovered block lives outside the state", async () => {
  // the hovered block is kept outside the state: following the pointer and hiding it make no transaction; another peer's edit moves it, typing clears it
  const view = mount([basicSetup(), blockHandle()], "<p>one</p><p>two</p>", 2);
  const hover = blockHandle.hoverOf(view);
  if (!hover) throw new Error("No hover");
  let transactions = 0;
  view.setProps({
    dispatchTransaction: (tr) => {
      transactions++;
      dispatchTransaction.call(view, tr);
    },
  });
  point(view, 6);
  expect([hover.get(), transactions]).toEqual([5, 0]);
  expect(blockHandle.hoverOf(view)).toBe(hover);
  // Another peer puts a block above it.
  view.dispatch(
    StateEffect.add(view.state.tr.insert(0, view.state.schema.nodes.paragraph!.create(null, view.state.schema.text("zero"))), remoteEffect.of(true)),
  );
  expect(hover.get()).toBe(11);
  blockHandle.hide(view);
  expect([hover.get(), transactions]).toEqual([null, 1]);
  point(view, 12);
  view.dispatch(view.state.tr.insertText("x", 2));
  expect(hover.get()).toBe(null);
});

test("each of a transaction's effects is read in order", async () => {
  // each of a transaction's effects is read, in order: the menu opened and closed in one sequence is closed
  const view = mount([basicSetup(), blockHandle()], "<p>one</p><p>two</p>", 2);
  point(view, 6);
  Command.sequence(blockHandle.openMenuAtPointer, blockHandle.closeMenu, blockHandle.openMenuAtPointer)(view.state, view.dispatch);
  expect(blockHandleOf(view.state)?.menu).toBe("pointer");
  Command.sequence(blockHandle.closeMenu, blockHandle.openMenuAtPointer, blockHandle.closeMenu)(view.state, view.dispatch);
  expect(blockHandleOf(view.state)?.menu).toBe(null);
});

test("two editors keep their own hovered block and menu", async () => {
  const extension = [basicSetup(), blockHandle()];
  const a = mount(extension, "<p>one</p><p>two</p>", 2);
  const b = new EditorView(document.createElement("div"), { state: stateOf(extension, ({ doc, p }) => doc(p("one"), p("two"))), dispatchTransaction });
  await point(a, 6);
  blockHandle.openMenuAtPointer(b.state, b.dispatch);
  expect([blockHandle.hoverOf(a)?.get(), blockHandle.hoverOf(b)?.get()]).toEqual([5, null]);
  expect([blockHandleOf(a.state)?.menu, blockHandleOf(b.state)?.menu]).toEqual([null, "pointer"]);
  b.destroy();
});

test("a tap shows the handle and says it was a finger's", async () => {
  // a look reads byTouch to put the handle off the line a finger is about to tap again
  const view = mount([basicSetup(), blockHandle()], "<p>one</p><p>two</p>", 2);
  // In the page, where the window hears the finger's press and lift.
  document.body.append(view.dom);
  const hover = blockHandle.hoverOf(view);
  if (!hover) throw new Error("No hover");
  view.posAtCoords = () => ({ pos: 6, inside: -1, affinity: 0 });
  const finger = (type: string) =>
    view.dom.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: 1, clientY: 1 }), { pointerType: "touch" }));
  finger("pointerdown");
  finger("pointerup");
  vi.advanceTimersToNextFrame();
  expect([hover.get(), hover.byTouch]).toEqual([5, true]);
  point(view, 6);
  expect([hover.get(), hover.byTouch]).toEqual([5, false]);
  view.dom.remove();
});
