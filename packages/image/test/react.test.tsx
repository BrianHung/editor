import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineImage } from "../src";
import { defineImageViews, useImageToolbar } from "../src/react";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineImage(), defineImageViews());

let view: EditorView;
let toolbar: ReturnType<typeof useImageToolbar>;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  toolbar = useImageToolbar();
  return null;
}

async function mount(content: string) {
  const result = render(
    <Editor.Root extension={extension} defaultContent={content}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  return result;
}

/** jsdom lays nothing out: give the image a width and its column room. */
function layout(container: HTMLElement, { image, column }: { image: number; column: number }) {
  const frame = container.querySelector<HTMLElement>("[data-slot=media-frame]")!;
  frame.getBoundingClientRect = () => ({ width: image }) as DOMRect;
  Object.defineProperty(container.querySelector("figure")!, "clientWidth", { value: column, configurable: true });
  for (const handle of container.querySelectorAll<HTMLElement>("[data-slot=media-resize]")) handle.setPointerCapture = () => {};
}

test("a side handle is a separator the arrow keys move, a step each", async () => {
  const { container } = await mount('<figure><img src="/a.png" alt="A chart"><figcaption></figcaption></figure>');
  layout(container, { image: 400, column: 700 });
  const right = container.querySelector<HTMLElement>("[data-slot=media-resize][data-side=right]")!;
  expect(right.getAttribute("role")).toBe("separator");
  expect(right.tabIndex).toBe(0);
  expect(right.hasAttribute("aria-hidden")).toBe(false);
  expect(right.getAttribute("aria-label")).toBeTruthy();
  // Centered, it grows on both sides: a 10px step is 20px wider.
  fireEvent.keyDown(right, { key: "ArrowRight" });
  expect(view.state.doc.firstChild!.attrs.width).toBe(420);
  fireEvent.keyDown(right, { key: "ArrowLeft" });
  expect(view.state.doc.firstChild!.attrs.width).toBe(400);
  expect(right.getAttribute("aria-valuenow")).toBe("400");
});

test("dragging a side handle resizes the image, keeping its shape, and stores the width once", async () => {
  const { container } = await mount('<figure><img src="/a.png" alt="A chart"><figcaption></figcaption></figure>');
  layout(container, { image: 400, column: 700 });
  const right = container.querySelector<HTMLElement>("[data-slot=media-resize][data-side=right]")!;
  const steps = view.state.doc;

  // Centered, it grows on both sides: 50px to the right is 100px wider.
  fireEvent.pointerDown(right, { button: 0, clientX: 500, pointerId: 1 });
  fireEvent.pointerMove(right, { clientX: 550, pointerId: 1 });
  expect(container.querySelector("figure")!.style.getPropertyValue("--editor-media-width")).toBe("500px");
  expect(view.state.doc).toBe(steps);
  fireEvent.pointerUp(right, { clientX: 550, pointerId: 1 });
  expect(view.state.doc.firstChild!.attrs.width).toBe(500);

  // Never wider than the column, nor narrower than the least width.
  fireEvent.pointerDown(right, { button: 0, clientX: 500, pointerId: 1 });
  fireEvent.pointerMove(right, { clientX: 2000, pointerId: 1 });
  fireEvent.pointerUp(right, { pointerId: 1 });
  expect(view.state.doc.firstChild!.attrs.width).toBe(700);
});

test("the size menu sets a share of the column; alignment and alt text keep the image selected", async () => {
  const { container } = await mount('<figure><img src="/a.png"><figcaption></figcaption></figure>');
  layout(container, { image: 400, column: 700 });
  fireEvent.mouseDown(container.querySelector("img")!, { button: 0 });
  expect(toolbar.open).toBe(true);
  expect(toolbar.alt).toBeNull();

  act(() => toolbar.setSize(0.5));
  expect(view.state.doc.firstChild!.attrs.width).toBe(350);
  act(() => toolbar.setAlign("start"));
  act(() => toolbar.setAlt("Quarterly sales"));
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ width: 350, align: "start", alt: "Quarterly sales" });
  expect(toolbar.open).toBe(true);
});
