import { defineBasicExtension } from "@editor-components/extensions";
import { act, cleanup, render } from "@testing-library/react";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { type UseBlockHandle, useBlockHandle } from "../src/react";

afterEach(cleanup);

const extension = defineBasicExtension();
let view: EditorView;
let handle: UseBlockHandle;

function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  handle = useBlockHandle();
  return null;
}

function App() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>one</p><ul><li><p>two</p></li><li><p>three</p></li></ul>">
      <Editor.Content />
      <Probe />
    </Editor.Root>
  );
}

test("⌘/ opens the block's menu from the text, for the block with the cursor", async () => {
  render(<App />);
  await act(async () => {});
  expect(handle.open).toBe(false);
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 9))); // in "two"
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "/", ctrlKey: true })));
  });
  expect(handle.menuOpen).toBe(true);
  expect(handle.openedFromKeyboard).toBe(true);
  // The list item, not its paragraph.
  expect(view.state.doc.nodeAt(handle.block!.from)?.type.name).toBe("list_item");
  expect(handle.open).toBe(true);
});

test("select() selects the block as a node, as a drag and the handle's menu act on it", async () => {
  render(<App />);
  await act(async () => {});
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    handle.setMenuOpen(true);
  });
  await act(async () => {
    handle.select();
  });
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  expect((view.state.selection as NodeSelection).node.textContent).toBe("one");
  await act(async () => handle.setMenuOpen(false));
  expect(handle.open).toBe(false);
});

test("a drag ends even when the button that started it is gone, so the handle comes back", async () => {
  render(<App />);
  await act(async () => {});
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    handle.setMenuOpen(true);
  });
  const dataTransfer = { clearData() {}, setData() {}, setDragImage() {}, effectAllowed: "" };
  await act(async () => {
    handle.dragProps.onDragStart({ dataTransfer, preventDefault() {} } as never);
  });
  expect(handle.dragging).toBe(true);
  // The handle hid, so its own dragend never comes: the drop on the page ends it.
  await act(async () => {
    window.dispatchEvent(new Event("drop"));
  });
  expect(handle.dragging).toBe(false);
});

test("the handle stays on its block through a collaborator's edit, and hides when you type", async () => {
  render(<App />);
  await act(async () => {});
  // The pointer over "three".
  view.posAtCoords = () => ({ pos: 16, inside: -1 });
  await act(async () => {
    view.dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 1, clientY: 1 }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  expect(handle.open).toBe(true);
  expect(view.state.doc.nodeAt(handle.block!.from)?.textContent).toBe("three");
  // Someone else adds a block above it.
  await act(async () => {
    view.dispatch(view.state.tr.insert(0, view.state.schema.nodes.paragraph!.create(null, view.state.schema.text("zero"))).setMeta("addToHistory", false));
  });
  expect(handle.open).toBe(true);
  expect(view.state.doc.nodeAt(handle.block!.from)?.textContent).toBe("three");
  await act(async () => void view.dispatch(view.state.tr.insertText("x")));
  expect(handle.open).toBe(false);
});
