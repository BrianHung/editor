import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { defineColumns } from "../src";
import { type UseColumnResize, useColumnResize } from "../src/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: EditorView;
let resize: UseColumnResize;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  resize = useColumnResize();
  return resize.open ? <div data-testid="handle" {...resize.handleProps} /> : null;
}

const pointer = (el: Element, type: string) =>
  el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX: 0, pointerId: 1, pointerType: "mouse" }));

test("a resize stores its widths on release, even after an edit above the row", async () => {
  const place = document.body.appendChild(document.createElement("div"));
  const root = createRoot(place);
  const content = "<p>x</p><div data-node='column_list'><div data-node='column'><p>A</p></div><div data-node='column'><p>B</p></div></div>";
  await act(async () =>
    root.render(
      <Editor.Root extension={union(defineBasicExtension(), defineColumns())} defaultContent={content}>
        <Editor.Content />
        <Probe />
      </Editor.Root>,
    ),
  );
  // Unlaid out, every box is at 0: the pointer at 0 is in the gap.
  await act(async () => {
    view.dom.querySelector("[data-node=column]")!.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 0 }));
    await new Promise(requestAnimationFrame);
  });
  const handle = place.querySelector("[data-slot=column-resize]")!;
  await act(async () => void pointer(handle, "pointerdown"));
  await act(async () => void pointer(handle, "pointermove"));
  await act(async () => void view.dispatch(view.state.tr.insertText("y", 1)));
  await act(async () => void pointer(handle, "pointerup"));
  expect(view.state.doc.lastChild!.firstChild!.attrs.width).not.toBeNull();
  await act(async () => root.unmount());
  place.remove();
});
