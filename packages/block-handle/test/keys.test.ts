import { addEffects, createState, dispatchTransaction, type Extension, remote, sequence, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { blockHandleOf, blockHoverOf, closeBlockMenu, defineBlockHandle, hideBlockHandle, openBlockMenu, showBlockMenu } from "../src";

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

/** The pointer over the block at `pos`, as the handle's plugin view follows it, a frame later. */
async function point(view: EditorView, pos: number) {
  view.posAtCoords = () => ({ pos, inside: -1, affinity: 0 });
  view.dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 1, clientY: 1 }));
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

test("the hovered block is kept outside the state: following the pointer makes no transaction; another peer's edit moves it, typing clears it, and hideBlockHandle hides it", async () => {
  const view = mount(union(defineBasicExtension(), defineBlockHandle()), "<p>one</p><p>two</p>", 2);
  const hover = blockHoverOf(view);
  let transactions = 0;
  view.setProps({
    dispatchTransaction: (tr) => {
      transactions++;
      dispatchTransaction.call(view, tr);
    },
  });
  await point(view, 6);
  expect([hover.get(), transactions]).toEqual([5, 0]);
  expect(blockHoverOf(view)).toBe(hover);
  // Another peer puts a block above it.
  view.dispatch(addEffects(view.state.tr.insert(0, view.state.schema.nodes.paragraph!.create(null, view.state.schema.text("zero"))), remote.of(true)));
  expect(hover.get()).toBe(11);
  // Asked, it only answers; run, it hides through a transaction of its own, outside the history.
  expect(hideBlockHandle(view.state)).toBe(true);
  expect(hover.get()).toBe(11);
  hideBlockHandle(view.state, view.dispatch);
  expect(hover.get()).toBe(null);
  await point(view, 12);
  view.dispatch(view.state.tr.insertText("x", 2));
  expect(hover.get()).toBe(null);
});

test("each of a transaction's effects is read, in order: the menu opened and closed in one sequence is closed, and a hide among them hides", async () => {
  const view = mount(union(defineBasicExtension(), defineBlockHandle()), "<p>one</p><p>two</p>", 2);
  await point(view, 6);
  sequence(openBlockMenu, closeBlockMenu, openBlockMenu)(view.state, view.dispatch);
  expect(blockHandleOf(view.state)?.menu).toBe("pointer");
  sequence(closeBlockMenu, hideBlockHandle, openBlockMenu, closeBlockMenu)(view.state, view.dispatch);
  expect([blockHandleOf(view.state)?.menu, blockHoverOf(view).get()]).toEqual([null, null]);
});

test("two editors from one extension each keep their own hovered block and menu", async () => {
  const extension = union(defineBasicExtension(), defineBlockHandle());
  const a = mount(extension, "<p>one</p><p>two</p>", 2);
  const b = new EditorView(document.createElement("div"), { state: createState(extension, { content: "<p>one</p><p>two</p>" }), dispatchTransaction });
  await point(a, 6);
  openBlockMenu(b.state, b.dispatch);
  expect([blockHoverOf(a).get(), blockHoverOf(b).get()]).toEqual([5, null]);
  expect([blockHandleOf(a.state)?.menu, blockHandleOf(b.state)?.menu]).toEqual([null, "pointer"]);
  b.destroy();
});
