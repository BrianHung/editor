import { docOf } from "@editor-components/test-utils";
import { nodeAttributes, StateEffect, union } from "@editor-components/core";
import { DOMSerializer } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";

import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { uploadPresence, type UploadPresenceEntry } from "../src";
import { image, useMediaToolbar } from "../src/react";
import { useDragging } from "../src/react/use-media-block";
import { remoteEffect } from "@editor-components/core/binding";

afterEach(cleanup);

/** What other peers' presence says they upload, as the test sets it. */
let heard: UploadPresenceEntry[] = [];
const listeners = new Set<() => void>();
const hear = (entries: UploadPresenceEntry[]) =>
  act(async () => {
    heard = entries;
    for (const listener of listeners) listener();
  });
const presence = uploadPresence.of({
  publish: () => {},
  get: () => heard,
  subscribe: (changed) => {
    listeners.add(changed);
    return () => listeners.delete(changed);
  },
});

const extension = union(basicSetup(), image(), presence);

let view: EditorView;
let toolbar: ReturnType<typeof useMediaToolbar>;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  toolbar = useMediaToolbar("image");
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

test("a side handle resizes by keys or drag, stored once", async () => {
  // a side handle is a separator the arrow keys and a drag move; a drag stores the width once, within the column
  const { container } = await mount('<figure><img src="/a.png" alt="A chart"><figcaption></figcaption></figure>');
  layout(container, { image: 400, column: 700 });
  const right = container.querySelector<HTMLElement>("[data-slot=media-resize][data-side=right]")!;
  expect(right.getAttribute("role")).toBe("separator");
  expect(right.tabIndex).toBe(0);
  expect(right.getAttribute("aria-label")).toBeTruthy();
  // Centered, it grows on both sides: a 10px step is 20px wider.
  fireEvent.keyDown(right, { key: "ArrowRight" });
  expect(view.state.doc.firstChild!.attrs.width).toBe(420);
  fireEvent.keyDown(right, { key: "ArrowLeft" });
  expect(right.getAttribute("aria-valuenow")).toBe("400");

  const steps = view.state.doc;
  fireEvent.pointerDown(right, { button: 0, clientX: 500, pointerId: 1 });
  fireEvent.pointerMove(right, { clientX: 550, pointerId: 1 });
  expect(container.querySelector("figure")!.style.getPropertyValue("--editor-media-width")).toBe("500px");
  expect(view.state.doc).toBe(steps);
  fireEvent.pointerUp(right, { clientX: 550, pointerId: 1 });
  expect(view.state.doc.firstChild!.attrs.width).toBe(500);

  fireEvent.pointerDown(right, { button: 0, clientX: 500, pointerId: 1 });
  fireEvent.pointerMove(right, { clientX: 2000, pointerId: 1 });
  fireEvent.pointerUp(right, { pointerId: 1 });
  expect(view.state.doc.firstChild!.attrs.width).toBe(700);

  // Cancelled: nothing stored, and the stored width drawn again.
  const stored = view.state.doc;
  fireEvent.pointerDown(right, { button: 0, clientX: 500, pointerId: 1 });
  fireEvent.pointerMove(right, { clientX: 400, pointerId: 1 });
  fireEvent.pointerCancel(right, { pointerId: 1 });
  expect(view.state.doc).toBe(stored);
});

test("the toolbar sets width share, alignment and alt", async () => {
  // the toolbar sets a share of the column, the alignment and alt text, and keeps the image selected
  const { container } = await mount('<figure><img src="/a.png"><figcaption></figcaption></figure>');
  layout(container, { image: 400, column: 700 });
  fireEvent.mouseDown(container.querySelector("img")!, { button: 0 });
  expect(toolbar.open).toBe(true);
  expect(toolbar.alt).toBeNull();

  act(() => toolbar.setSize(0.5));
  act(() => toolbar.setAlign("start"));
  act(() => toolbar.setAlt("Quarterly sales"));
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ width: 350, align: "start", alt: "Quarterly sales" });
  expect(toolbar.open).toBe(true);
});

/** An image another peer put in and is uploading into, as it arrives here. */
const remoteUpload = (attrs: Record<string, unknown>) =>
  act(() => view.dispatch(StateEffect.add(view.state.tr.insert(0, view.state.schema.nodes.image!.create(attrs)), remoteEffect.of(true))));

test("a peer's uploading image shows its status", async () => {
  // an image another peer is uploading keeps its box and says it is uploading, with no button to pick one
  const { container } = await mount("<p></p>");
  await hear([{ id: "u1", status: "uploading" }]);
  remoteUpload({ upload: "u1", uploadName: "photo.png", aspectRatio: 1.5, width: 300 });
  const figure = container.querySelector<HTMLElement>("figure[data-node=image]")!;
  expect(figure.dataset.status).toBe("uploading");
  expect(figure.getAttribute("aria-busy")).toBe("true");
  expect(figure.style.getPropertyValue("--editor-media-aspect")).toBe("1.5");
  expect(figure.querySelector("[data-slot=media-status]")?.getAttribute("role")).toBe("status");
  expect(figure.querySelector("[data-slot=media-placeholder]")).toBeNull();
  expect(figure.querySelector("[data-slot=media-upload-name]")?.textContent).toBe("photo.png");
});

test("a peer's failed upload offers Remove, not Retry", async () => {
  // an image whose upload failed on another peer says so, with Remove rather than Retry
  const { container } = await mount("<p></p>");
  await hear([{ id: "u1", status: "failed" }]);
  remoteUpload({ upload: "u1", uploadName: "photo.png" });
  const figure = container.querySelector<HTMLElement>("figure[data-node=image]")!;
  expect(figure.dataset.status).toBe("failed");
  expect(figure.querySelector("[role=alert]")?.textContent).toBe("Upload failed");
  expect(figure.querySelector("[data-slot=media-retry]")).toBeNull();
  act(() => fireEvent.click(figure.querySelector("[data-slot=media-remove]")!));
  expect(view.state.doc.toString()).toBe("doc(paragraph)");
});

test("an abandoned upload says it didn't finish", async () => {
  const { container } = await mount("<p></p>");
  await hear([{ id: "u1", status: "uploading" }]);
  remoteUpload({ upload: "u1", uploadName: "photo.png" });
  const figure = container.querySelector<HTMLElement>("figure[data-node=image]")!;
  expect(figure.dataset.status).toBe("uploading");
  await hear([]);
  expect(figure.dataset.status).toBe("stale");
  expect(figure.querySelector("[role=alert]")?.textContent).toBe("Upload didn't finish");
  expect(figure.querySelector("[data-slot=media-remove]")).not.toBeNull();
});

let dragging = false;
function DragProbe() {
  dragging = useDragging();
  return null;
}

test("a desktop drag raises the frames' shield", async () => {
  // a file dragged in from the desktop, which starts no drag in the page, raises the frames' shield until the pointer moves again
  render(
    <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p()))}>
      <DragProbe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(dragging).toBe(false);
  await act(async () => void window.dispatchEvent(new Event("dragenter")));
  expect(dragging).toBe(true);
  await act(async () => void window.dispatchEvent(new Event("pointermove")));
  expect(dragging).toBe(false);
});

test("an image that fails to load says why", async () => {
  // an image whose source doesn't load shows why in its place, naming the host, and shows the picture again once its source changes
  const { container } = await mount('<figure><img src="https://upload.example.org/a.png" alt="A chart"><figcaption></figcaption></figure>');
  await act(async () => {
    fireEvent.error(container.querySelector("figure img")!);
  });
  const error = container.querySelector<HTMLElement>("[data-slot=media-error]");
  expect(error?.textContent).toContain("This image couldn't be loaded.");
  expect(error?.querySelector("[data-slot=media-error-source]")?.textContent).toBe("upload.example.org");
  expect(container.querySelector("figure img")).toBeNull();
  await act(async () => {
    view.dispatch(view.state.tr.setNodeAttribute(0, "src", "https://upload.example.org/b.png"));
  });
  expect(container.querySelector("[data-slot=media-error]")).toBeNull();
  expect(container.querySelector("figure img")?.getAttribute("src")).toBe("https://upload.example.org/b.png");
});

test("an image's every element is a part with the block's state", async () => {
  // drawn by React and by toDOM alike, the picture is a part a look classes, and each part says the block is selected
  const look = nodeAttributes.of({ "media-image": { class: "look-image" }, "media-caption": { class: "look-caption" } });
  const { container } = render(
    <Editor.Root
      extension={union(extension, look)}
      defaultContent='<figure data-node="image"><img src="/a.png" alt="A"><figcaption>Hills</figcaption></figure>'
    >
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  const img = container.querySelector("img")!;
  expect(img.getAttribute("data-slot")).toBe("media-image");
  expect(img.className).toBe("look-image");
  expect(img.hasAttribute("data-selected")).toBe(false);
  await act(async () => void view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0))));
  const parts = [...container.querySelectorAll("figure [data-slot]")];
  expect(parts.length).toBeGreaterThan(2);
  expect(parts.filter((part) => !part.hasAttribute("data-selected")).map((part) => part.getAttribute("data-slot"))).toEqual([]);
  expect(container.querySelector("figcaption")?.getAttribute("data-status")).toBe("ready");
  const html = new XMLSerializer().serializeToString(DOMSerializer.fromSchema(view.state.schema).serializeFragment(view.state.doc.content));
  expect(html).toContain('data-slot="media-image"');
});
