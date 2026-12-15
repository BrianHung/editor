import { defineBasicExtension } from "@editor-components/basic";
import { defineMode, setMode, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { defineFile, type MediaUpload, retryMediaUpload, uploadMedia } from "../src";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => vi.useRealTimers());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

test("in the view mode, retryMediaUpload does nothing, as uploadMedia and replaceMedia do", async () => {
  let calls = 0;
  const upload: MediaUpload = () => (calls++, Promise.reject(new Error("offline")));
  const { view, select, destroy } = setup(union(defineBasicExtension(), defineFile({ upload }), defineMode({ mode: "edit" })), "<p></p>");
  select(1);
  expect(await uploadMedia(view, [new File(["%PDF"], "a.pdf", { type: "application/pdf" })])).toBe(true);
  expect(calls).toBe(1);
  setMode("view")(view.state, view.dispatch);
  void retryMediaUpload(view, 0);
  await vi.advanceTimersByTimeAsync(16);
  expect(calls).toBe(1);
  destroy();
});
