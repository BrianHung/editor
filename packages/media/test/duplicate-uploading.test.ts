import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { mediaUploadAt } from "../src/placeholder";
import { defineImage, type MediaUpload, type MediaUploadOptions, uploadMedia } from "../src";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => vi.useRealTimers());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

test("a copy of a block pasted while it uploads isn't left marked uploading forever", async () => {
  const calls: (MediaUploadOptions & { finish: (src: string) => void })[] = [];
  const upload: MediaUpload = (_file, options) => new Promise((resolve) => calls.push({ ...options, finish: (src) => resolve({ src }) }));
  const { view, select, destroy } = setup(union(defineBasicExtension(), defineImage({ upload })), "<p></p>");
  select(1);
  const done = uploadMedia(view, [new File(["png"], "a.png", { type: "image/png" })]);
  await vi.advanceTimersByTimeAsync(16);
  // Copy the uploading image and paste it at the end, as ⌘C ⌘V does.
  const slice = view.state.doc.slice(0, view.state.doc.firstChild!.nodeSize);
  view.dispatch(view.state.tr.replace(view.state.doc.content.size, view.state.doc.content.size, slice));
  calls[0]!.finish("https://cdn.example/a.png");
  await done;
  await vi.advanceTimersByTimeAsync(16);
  const copies: { src: unknown; upload: unknown; status: unknown }[] = [];
  view.state.doc.descendants((node, pos) => {
    if (node.type.name === "image") copies.push({ src: node.attrs.src, upload: node.attrs.upload, status: mediaUploadAt(view.state, pos)?.status ?? null });
    return false;
  });
  expect(copies).toEqual([
    { src: "https://cdn.example/a.png", upload: null, status: null },
    { src: "https://cdn.example/a.png", upload: null, status: null },
  ]);
  destroy();
});
