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

test("on the uploader's own page, a copy of a block whose upload failed says it failed, as the original does, not that its uploader went away", async () => {
  const calls: (MediaUploadOptions & { fail: () => void })[] = [];
  const upload: MediaUpload = (_file, options) => new Promise((_resolve, reject) => calls.push({ ...options, fail: () => reject(new Error("offline")) }));
  const { view, select, destroy } = setup(union(defineBasicExtension(), defineImage({ upload })), "<p></p>");
  select(1);
  const done = uploadMedia(view, [new File(["png"], "a.png", { type: "image/png" })]);
  await vi.advanceTimersByTimeAsync(16);
  const slice = view.state.doc.slice(0, view.state.doc.firstChild!.nodeSize);
  view.dispatch(view.state.tr.replace(view.state.doc.content.size, view.state.doc.content.size, slice));
  calls[0]!.fail();
  await done;
  await vi.advanceTimersByTimeAsync(16);
  const statuses: unknown[] = [];
  view.state.doc.descendants((node, pos) => {
    if (node.type.name === "image") statuses.push(mediaUploadAt(view.state, pos)?.status ?? null);
    return false;
  });
  expect(statuses).toEqual(["failed", "failed"]);
  destroy();
});
