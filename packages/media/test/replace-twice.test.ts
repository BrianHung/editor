import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { closeHistory, undo } from "prosemirror-history";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { defineFile, type MediaUpload, type MediaUploadOptions, replaceMedia } from "../src";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => vi.useRealTimers());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

const OLD = '<div data-node="file"><a href="https://cdn.example/old.pdf" download="old.pdf">old.pdf</a></div><p>hi</p>';
const pdf = (name: string) => new File(["%PDF"], name, { type: "application/pdf" });

function controlled() {
  const calls: (MediaUploadOptions & { finish: (src: string) => void; fail: () => void })[] = [];
  const upload: MediaUpload = (_file, options) =>
    new Promise((resolve, reject) => calls.push({ ...options, finish: (src) => resolve({ src }), fail: () => reject(new Error("offline")) }));
  return { upload, calls };
}

test("a second file replacing a block whose first replacement still runs, then failing, gives back the block's own file", async () => {
  const { upload, calls } = controlled();
  const { view, destroy } = setup(union(defineBasicExtension(), defineFile({ upload })), OLD);
  void replaceMedia(view, pdf("first.pdf"), 0);
  await vi.advanceTimersByTimeAsync(16);
  const second = replaceMedia(view, pdf("second.pdf"), 0);
  await vi.advanceTimersByTimeAsync(16);
  calls[1]!.fail();
  expect(await second).toBe(false);
  await vi.advanceTimersByTimeAsync(16);
  // The block's address is old.pdf; its name must be too, not the abandoned first replacement's.
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/old.pdf", name: "old.pdf", upload: null });
  destroy();
});

test("a second replacement that succeeds undoes back to the block's own file, in one step", async () => {
  const { upload, calls } = controlled();
  const { view, destroy } = setup(union(defineBasicExtension(), defineFile({ upload })), OLD);
  view.dispatch(closeHistory(view.state.tr));
  void replaceMedia(view, pdf("first.pdf"), 0);
  await vi.advanceTimersByTimeAsync(16);
  const second = replaceMedia(view, pdf("second.pdf"), 0);
  await vi.advanceTimersByTimeAsync(16);
  calls[1]!.finish("https://cdn.example/second.pdf");
  expect(await second).toBe(true);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/second.pdf", name: "second.pdf" });
  undo(view.state, view.dispatch);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/old.pdf", name: "old.pdf", upload: null });
  destroy();
});
