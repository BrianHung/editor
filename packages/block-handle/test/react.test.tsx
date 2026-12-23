import { docOf } from "@editor-components/test-utils";
import { StateEffect, union } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { act, cleanup, render } from "@testing-library/react";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { BlockSelection, blockSelection } from "@editor-components/block-selection";
import { blockHandle } from "../src";
import { type UseBlockHandle, useBlockHandle } from "../src/react";
import { remoteEffect } from "@editor-components/core/binding";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const extension = union(basicSetup(), blockHandle());
let view: EditorView;
let handle: UseBlockHandle;
let renders = 0;

function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  handle = useBlockHandle();
  renders++;
  return null;
}

async function mount(ext = extension) {
  render(
    <Editor.Root extension={ext} defaultContent={docOf(ext, ({ doc, li, p, ul }) => doc(p("one"), ul(li(p("two")), li(p("three")))))}>
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
}

test("⌘/ opens the cursor block's menu and selects it", async () => {
  // ⌘/ opens the block's menu from the text for the block with the cursor; select() selects it as a node, as the menu and a drag act on it
  await mount();
  expect(handle.open).toBe(false);
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 9))); // in "two"
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "/", ctrlKey: true })));
  });
  expect([handle.open, handle.menuOpen, handle.openedFromKeyboard]).toEqual([true, true, true]);
  // The list item, not its paragraph.
  expect(view.state.doc.nodeAt(handle.block!.from)?.type.name).toBe("list_item");
  await act(async () => void handle.select());
  expect((view.state.selection as NodeSelection).node.type.name).toBe("list_item");
  await act(async () => handle.setMenuOpen(false));
  expect(handle.open).toBe(false);
});

test("typing doesn't re-render the handle", async () => {
  await mount();
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2))));
  const before = renders;
  for (const ch of "hello") await act(async () => void view.dispatch(view.state.tr.insertText(ch)));
  expect(renders).toBe(before);
});

test("a drag ends even when its button is gone", async () => {
  // a drag ends even when the button that started it is gone, so the handle comes back
  await mount();
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    handle.setMenuOpen(true);
  });
  const dataTransfer = { clearData() {}, setData() {}, setDragImage() {}, effectAllowed: "" };
  await act(async () => {
    handle.dragProps.onDragStart({ dataTransfer, preventDefault() {} } as never);
  });
  expect([handle.dragging, handle.menuOpen, view.state.selection instanceof NodeSelection]).toEqual([true, false, true]);
  // The handle hid, so its own dragend never comes: the drop on the page ends it.
  await act(async () => void window.dispatchEvent(new Event("drop")));
  expect(handle.dragging).toBe(false);
});

test("the handle follows its block and hides when you type", async () => {
  // the handle follows its block through another peer's edit, stays while the pointer moves onto it, and hides when you type
  await mount();
  // The pointer over "three".
  view.posAtCoords = () => ({ pos: 16, inside: -1, affinity: 0 });
  await act(async () => {
    view.dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 1, clientY: 1 }));
    vi.advanceTimersToNextFrame();
  });
  expect(view.state.doc.nodeAt(handle.block!.from)?.textContent).toBe("three");
  // Someone else adds a block above it.
  await act(async () => {
    view.dispatch(
      StateEffect.add(view.state.tr.insert(0, view.state.schema.nodes.paragraph!.create(null, view.state.schema.text("zero"))), remoteEffect.of(true)),
    );
  });
  expect(view.state.doc.nodeAt(handle.block!.from)?.textContent).toBe("three");
  // Off the text and onto the handle keeps it, as does a press leaving the handle; off the handle to elsewhere hides it.
  const part = document.body.appendChild(document.createElement("div"));
  part.setAttribute("data-block-handle-part", "");
  await act(async () => void view.dom.dispatchEvent(new MouseEvent("mouseleave", { relatedTarget: part })));
  expect(handle.open).toBe(true);
  await act(async () => handle.partProps.onPointerLeave({ relatedTarget: document.body, buttons: 1 } as never));
  expect(handle.open).toBe(true);
  await act(async () => handle.partProps.onPointerLeave({ relatedTarget: document.body, buttons: 0 } as never));
  expect(handle.open).toBe(false);
  part.remove();
  await act(async () => {
    view.dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 1, clientY: 1 }));
    vi.advanceTimersToNextFrame();
  });
  expect(handle.open).toBe(true);
  await act(async () => void view.dispatch(view.state.tr.insertText("x")));
  expect(handle.open).toBe(false);
});

test("the handle hides while text in its block is selected", async () => {
  // the handle hides while text in its block is selected, as the formatting toolbar is up then, and comes back once it is a cursor
  await mount();
  view.posAtCoords = () => ({ pos: 2, inside: -1, affinity: 0 });
  const hover = async () =>
    act(async () => {
      view.dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 1, clientY: 1 }));
      vi.advanceTimersToNextFrame();
    });
  await hover();
  expect(handle.open).toBe(true);
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 4))));
  await hover();
  expect(handle.open).toBe(false);
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4))));
  await hover();
  expect(handle.open).toBe(true);
});

test("⌘/ with blocks selected opens the menu for them all", async () => {
  await mount(union(basicSetup(), blockSelection(), blockHandle()));
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, 0, 5)));
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "/", ctrlKey: true })));
  });
  expect([handle.open, handle.menuOpen, handle.openedFromKeyboard]).toEqual([true, true, true]);
  expect(handle.block).toMatchObject({ from: 0, to: view.state.doc.content.size });
  await act(async () => void handle.select());
  expect(view.state.selection).toBeInstanceOf(BlockSelection);
});
