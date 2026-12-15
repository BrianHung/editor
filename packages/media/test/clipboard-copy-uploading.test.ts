import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { NodeSelection, Selection } from "prosemirror-state";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { defineImage, type MediaUpload, type MediaUploadOptions, uploadMedia } from "../src";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => vi.useRealTimers());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

test("an uploading image copied with ⌘C and pasted with ⌘V (through the clipboard's HTML, as ProseMirror always pastes) is a copy that takes the uploaded file", async () => {
  const calls: (MediaUploadOptions & { finish: (src: string) => void })[] = [];
  const upload: MediaUpload = (_file, options) => new Promise((resolve) => calls.push({ ...options, finish: (src) => resolve({ src }) }));
  const { view, select, destroy } = setup(union(defineBasicExtension(), defineImage({ upload })), "<p></p>");
  select(1);
  const done = uploadMedia(view, [new File(["png"], "a.png", { type: "image/png" })]);
  await vi.advanceTimersByTimeAsync(16);
  // ⌘C on the selected, uploading image: what ProseMirror puts on the clipboard.
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
  const { dom } = view.serializeForClipboard(view.state.selection.content());
  // ⌘V at the end of the page.
  view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc)));
  view.pasteHTML(dom.innerHTML, Object.assign(new Event("paste"), { clipboardData: null }) as unknown as ClipboardEvent);
  calls[0]!.finish("https://cdn.example/a.png");
  await done;
  await vi.advanceTimersByTimeAsync(16);
  const images: unknown[] = [];
  view.state.doc.descendants((node) => {
    if (node.type.name === "image") images.push(node.attrs.src);
    return false;
  });
  expect(images).toEqual(["https://cdn.example/a.png", "https://cdn.example/a.png"]);
  destroy();
});
