import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import type { Transaction } from "prosemirror-state";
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

const pointer = (el: Element, type: string, clientX = 0) =>
  el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX, pointerId: 1, pointerType: "mouse" }));

/** The editor's row, a fixed 400 wide: two columns of 196 and a gap of 8 between them. */
function layOut() {
  const row = view.dom.querySelector<HTMLElement>("[data-node=column_list]")!;
  const [a, b] = row.querySelectorAll<HTMLElement>("[data-node=column]");
  row.getBoundingClientRect = () => new DOMRect(0, 0, 400, 100);
  a!.getBoundingClientRect = () => new DOMRect(0, 0, 196, 100);
  b!.getBoundingClientRect = () => new DOMRect(204, 0, 196, 100);
  return [a!, b!] as const;
}

async function mount() {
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
  return {
    place,
    async unmount() {
      await act(async () => root.unmount());
      place.remove();
    },
  };
}

/** Point at the gap between the columns, and get the handle shown there. */
async function handleAt(place: HTMLElement, x: number) {
  await act(async () => {
    view.dom.querySelector("[data-node=column]")!.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: x }));
    await new Promise(requestAnimationFrame);
  });
  return place.querySelector("[data-slot=column-resize]")!;
}

test("a resize draws its widths in the DOM as it moves, and stores them as one change when it ends", async () => {
  const { place, unmount } = await mount();
  const [a, b] = layOut();
  // The resize's own column view draws the columns as the row's children, with nothing around them.
  expect([...a.parentElement!.children]).toEqual([a, b]);
  const handle = await handleAt(place, 200);
  const transactions: Transaction[] = [];
  const dispatch = view.dispatch.bind(view);
  view.dispatch = (tr) => {
    transactions.push(tr);
    dispatch(tr);
  };
  await act(async () => void pointer(handle, "pointerdown", 200));
  // 40 of the 392 the shares divide: a tenth more for the first column.
  await act(async () => void pointer(handle, "pointermove", 240));
  await act(async () => void pointer(handle, "pointermove", 278.4));
  // A redraw of the editor leaves the widths drawn.
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
  expect(Number(a.style.getPropertyValue("--editor-column-width"))).toBeCloseTo(0.7);
  expect(Number(b.style.getPropertyValue("--editor-column-width"))).toBeCloseTo(0.3);
  expect(view.state.doc.lastChild!.firstChild!.attrs.width).toBeNull();
  expect(transactions).toHaveLength(0);
  await act(async () => void pointer(handle, "pointerup", 278.4));
  expect(transactions.filter((tr) => tr.docChanged)).toHaveLength(1);
  const widths = view.state.doc.lastChild!.content.content.map((column) => column.attrs.width);
  expect(widths[0]).toBeCloseTo(0.7);
  expect(widths[1]).toBeCloseTo(0.3);
  await unmount();
});

test("a resize stores its widths on release, even after an edit above the row", async () => {
  const { place, unmount } = await mount();
  // Unlaid out, every box is at 0: the pointer at 0 is in the gap.
  const handle = await handleAt(place, 0);
  await act(async () => void pointer(handle, "pointerdown"));
  await act(async () => void pointer(handle, "pointermove"));
  await act(async () => void view.dispatch(view.state.tr.insertText("y", 1)));
  await act(async () => void pointer(handle, "pointerup"));
  expect(view.state.doc.lastChild!.firstChild!.attrs.width).not.toBeNull();
  await unmount();
});
