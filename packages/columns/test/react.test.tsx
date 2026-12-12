import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { defineColumns } from "../src";
import { type UseColumnResize, useColumnResize } from "../src/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => void vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "setTimeout", "clearTimeout"] }));
afterEach(() => void vi.useRealTimers());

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

async function mount(
  content = "<p>x</p><div data-node='column_list'><div data-node='column'><p>A</p></div><div data-node='column'><p>B</p></div></div>",
) {
  const place = document.body.appendChild(document.createElement("div"));
  const root = createRoot(place);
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
    vi.advanceTimersToNextFrame();
  });
  return place.querySelector("[data-slot=column-resize]")!;
}

/** The transactions the view dispatches from now on. */
function record(): Transaction[] {
  const transactions: Transaction[] = [];
  const dispatch = view.dispatch.bind(view);
  view.dispatch = (tr) => {
    transactions.push(tr);
    dispatch(tr);
  };
  return transactions;
}

const frame = () => act(async () => void vi.advanceTimersToNextFrame());
const widthsOf = (el: HTMLElement) => Number(el.style.getPropertyValue("--editor-column-preview-width"));

test("a resize draws its widths in the DOM as it moves, and stores them as one change when it ends", async () => {
  const { place, unmount } = await mount();
  const [a, b] = layOut();
  expect([...a.parentElement!.children]).toEqual([a, b]);
  const handle = await handleAt(place, 200);
  const transactions = record();
  await act(async () => void pointer(handle, "pointerdown", 200));
  // 40 of the 392 the shares divide: a tenth more for the first column.
  await act(async () => void pointer(handle, "pointermove", 240));
  await act(async () => void pointer(handle, "pointermove", 278.4));
  await frame();
  expect(widthsOf(a)).toBeCloseTo(0.7);
  expect(widthsOf(b)).toBeCloseTo(0.3);
  expect(view.state.doc.lastChild!.firstChild!.attrs.width).toBeNull();
  expect(transactions.filter((tr) => tr.docChanged)).toHaveLength(0);
  await act(async () => void pointer(handle, "pointerup", 278.4));
  expect(transactions.filter((tr) => tr.docChanged)).toHaveLength(1);
  const widths = view.state.doc.lastChild!.content.content.map((column) => column.attrs.width);
  expect(widths[0]).toBeCloseTo(0.7);
  expect(widths[1]).toBeCloseTo(0.3);
  await unmount();
});

test("a resize previews at most once a frame, and not again for widths already drawn", async () => {
  const { place, unmount } = await mount();
  layOut();
  const handle = await handleAt(place, 200);
  const transactions = record();
  await act(async () => void pointer(handle, "pointerdown", 200));
  for (const x of [210, 220, 230, 240]) await act(async () => void pointer(handle, "pointermove", x));
  expect(transactions).toHaveLength(0);
  await frame();
  expect(transactions).toHaveLength(1);
  // The same place again: nothing to draw.
  await act(async () => void pointer(handle, "pointermove", 240));
  await frame();
  expect(transactions).toHaveLength(1);
  await act(async () => void pointer(handle, "pointerup", 240));
  await unmount();
});

test("a cancelled resize draws the row's own widths again and stores nothing", async () => {
  const { place, unmount } = await mount();
  const [a] = layOut();
  const handle = await handleAt(place, 200);
  const before = view.state.doc;
  await act(async () => void pointer(handle, "pointerdown", 200));
  await act(async () => void pointer(handle, "pointermove", 240));
  await frame();
  expect(widthsOf(a)).toBeCloseTo(0.6);
  await act(async () => void pointer(handle, "pointercancel", 240));
  expect(view.state.doc).toBe(before);
  expect(a.style.getPropertyValue("--editor-column-preview-width")).toBe("");
  await unmount();
});

test("a resize released at widths that store as the row's own ends its preview", async () => {
  const { place, unmount } = await mount(
    "<p>x</p><div data-node='column_list'><div data-node='column' data-width='0.5'><p>A</p></div><div data-node='column' data-width='0.5'><p>B</p></div></div>",
  );
  const [a] = layOut();
  const handle = await handleAt(place, 200);
  const before = view.state.doc;
  await act(async () => void pointer(handle, "pointerdown", 200));
  // Far less than the share widths are stored to.
  await act(async () => void pointer(handle, "pointermove", 200.01));
  await frame();
  expect(widthsOf(a)).toBeGreaterThan(0.5);
  await act(async () => void pointer(handle, "pointerup", 200.01));
  expect(view.state.doc).toBe(before);
  expect(a.style.getPropertyValue("--editor-column-preview-width")).toBe("");
  await unmount();
});

test("a resize released where it started stores nothing, so leaves no undo step", async () => {
  const { place, unmount } = await mount();
  layOut();
  const handle = await handleAt(place, 200);
  const transactions = record();
  await act(async () => void pointer(handle, "pointerdown", 200));
  await act(async () => void pointer(handle, "pointermove", 240));
  await frame();
  await act(async () => void pointer(handle, "pointermove", 200));
  await act(async () => void pointer(handle, "pointerup", 200));
  expect(transactions.filter((tr) => tr.docChanged)).toHaveLength(0);
  await unmount();
});

test("a resize stores its widths on release, even after an edit above the row", async () => {
  const { place, unmount } = await mount();
  layOut();
  const handle = await handleAt(place, 200);
  await act(async () => void pointer(handle, "pointerdown", 200));
  await act(async () => void pointer(handle, "pointermove", 240));
  await act(async () => void view.dispatch(view.state.tr.insertText("y", 1)));
  await act(async () => void pointer(handle, "pointerup", 240));
  expect(view.state.doc.lastChild!.firstChild!.attrs.width).toBeCloseTo(0.6);
  await unmount();
});
