import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { forwardRef } from "react";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { blockHandle } from "../src";
import { BlockHandle, BlockHandleLabels, type UseBlockHandle, useBlockHandle } from "../src/react";

afterEach(cleanup);
// jsdom lays out no text: the view, scrolling to a cursor in text, measures a range.
Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
Range.prototype.getBoundingClientRect = () => new DOMRect();

const extension = union(basicSetup(), blockHandle());
let view: EditorView;
let handle: UseBlockHandle;

/** A button of the app's, for `render`. */
const Trigger = forwardRef<HTMLButtonElement, React.ComponentProps<"button">>(function Trigger(props, ref) {
  return <button ref={ref} type="button" data-app-trigger="" {...props} />;
});

function Handle() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  handle = useBlockHandle();
  return (
    <BlockHandle.Root value={handle}>
      <BlockHandle.Add insertText="/" />
      <BlockHandle.Drag render={<Trigger className="app" />} />
    </BlockHandle.Root>
  );
}

async function mount() {
  render(
    <Editor.Root extension={extension} defaultContent="<p>one</p><ul><li><p>two</p></li><li><p>three</p></li></ul>">
      <Editor.Content />
      <Handle />
    </Editor.Root>,
  );
  await act(async () => {});
  await hover(16);
}

/** The pointer over the block at `pos`: "three"'s list item at first. */
async function hover(pos: number) {
  view.posAtCoords = () => ({ pos, inside: -1, affinity: 0 });
  await act(async () => {
    view.dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 1, clientY: 1 }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

const blocks = () => {
  const out: string[] = [];
  view.state.doc.descendants((node) => {
    if (node.isTextblock) out.push(node.textContent);
  });
  return out;
};

test("Add inserts a sibling list item with its insertText", async () => {
  // Add adds another item beside a list item, below or with ⌥ above, and types its insertText into it
  await mount();
  const add = screen.getByRole("button", { name: "Add a block below" });
  expect(add.getAttribute("data-slot")).toBe("block-handle-add");
  await act(async () => void fireEvent.click(add));
  expect(view.state.doc.child(1).childCount).toBe(3);
  expect(blocks()).toEqual(["one", "two", "three", "/"]);
  await hover(9);
  await act(async () => void fireEvent.click(add, { altKey: true }));
  expect(blocks()).toEqual(["one", "/", "two", "three", "/"]);
});

test("Drag renders the app's element and selects on click", async () => {
  // Drag renders the app's element with its props over it; a click selects the block and opens the menu, a key's click doesn't
  await mount();
  const drag = screen.getByRole("button", { name: "Block options" });
  expect([drag.hasAttribute("data-app-trigger"), drag.className, drag.getAttribute("data-slot"), drag.getAttribute("draggable")]).toEqual([
    true,
    "app",
    "block-handle-drag",
    "true",
  ]);
  await act(async () => void fireEvent.click(drag, { detail: 0 }));
  expect(handle.menuOpen).toBe(false);
  await act(async () => {
    fireEvent.mouseDown(drag, { button: 0 });
    fireEvent.mouseUp(window);
    fireEvent.click(drag, { detail: 1 });
  });
  expect(handle.menuOpen).toBe(true);
  expect(view.state.selection instanceof NodeSelection && view.state.selection.node.type.name).toBe("list_item");
  // A click that starts with the menu open leaves it to the menu, to close.
  await act(async () => {
    fireEvent.mouseDown(drag, { button: 0 });
    fireEvent.mouseUp(window);
    fireEvent.click(drag, { detail: 1 });
  });
  expect(handle.menuOpen).toBe(true);
});

test("the parts' words come from BlockHandleLabels", async () => {
  render(
    <BlockHandleLabels.Provider value={{ add: "Ajouter un bloc", drag: "Options du bloc" }}>
      <Editor.Root extension={extension} defaultContent="<p>un</p>">
        <Editor.Content />
        <Handle />
      </Editor.Root>
    </BlockHandleLabels.Provider>,
  );
  await act(async () => {});
  expect(screen.getByRole("button", { name: "Ajouter un bloc" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Options du bloc" })).toBeTruthy();
});
