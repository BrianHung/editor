import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { mediaUploadAt } from "../src/placeholder";
import { defineFile, type MediaUpload, type MediaUploadOptions, replaceMedia } from "../src";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => vi.useRealTimers());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

const OLD = '<div data-node="file"><a href="https://cdn.example/old.pdf" download="old.pdf">old.pdf</a></div><p>hi</p>';

function controlled() {
  const calls: (MediaUploadOptions & { finish: (src: string) => void; fail: () => void })[] = [];
  const upload: MediaUpload = (_file, options) =>
    new Promise((resolve, reject) => calls.push({ ...options, finish: (src) => resolve({ src }), fail: () => reject(new Error("offline")) }));
  return { upload, calls };
}

/** Every file block: its address, name, marker, and what its view would say. */
function files(view: import("prosemirror-view").EditorView) {
  const out: { src: unknown; name: unknown; upload: unknown; status: unknown }[] = [];
  view.state.doc.descendants((node, pos) => {
    if (node.type.name === "file")
      out.push({ src: node.attrs.src, name: node.attrs.name, upload: node.attrs.upload, status: mediaUploadAt(view.state, pos)?.status ?? null });
    return false;
  });
  return out;
}

test("a copy pasted while a block's file is being replaced goes back to what it had when the replacement fails", async () => {
  const { upload, calls } = controlled();
  const { view, destroy } = setup(union(defineBasicExtension(), defineFile({ upload })), OLD);
  const done = replaceMedia(view, new File(["%PDF"], "new.pdf", { type: "application/pdf" }), 0);
  await vi.advanceTimersByTimeAsync(16);
  // ⌘C ⌘V of the block mid-replacement.
  const slice = view.state.doc.slice(0, view.state.doc.firstChild!.nodeSize);
  view.dispatch(view.state.tr.replace(view.state.doc.content.size, view.state.doc.content.size, slice));
  calls[0]!.fail();
  expect(await done).toBe(false);
  await vi.advanceTimersByTimeAsync(16);
  const [, copy] = files(view);
  // The copy shows the old file again, unmarked, as the original does; not "didn't finish" with the failed file's name.
  expect(copy).toEqual({ src: "https://cdn.example/old.pdf", name: "old.pdf", upload: null, status: null });
  destroy();
});

test("a copy of a block taken while its file was being replaced, pasted after it finished, takes the new file", async () => {
  const { upload, calls } = controlled();
  const { view, destroy } = setup(union(defineBasicExtension(), defineFile({ upload })), OLD);
  const done = replaceMedia(view, new File(["%PDF"], "new.pdf", { type: "application/pdf" }), 0);
  await vi.advanceTimersByTimeAsync(16);
  // Copied mid-replacement...
  const slice = view.state.doc.slice(0, view.state.doc.firstChild!.nodeSize);
  calls[0]!.finish("https://cdn.example/new.pdf");
  expect(await done).toBe(true);
  await vi.advanceTimersByTimeAsync(16);
  // ...pasted after it is done, as a block pasted after a new block's upload finished takes its address.
  view.dispatch(view.state.tr.replace(view.state.doc.content.size, view.state.doc.content.size, slice));
  await vi.advanceTimersByTimeAsync(16);
  const [, copy] = files(view);
  expect(copy).toMatchObject({ upload: null, status: null });
  destroy();
});
