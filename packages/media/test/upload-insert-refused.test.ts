import { defineBasicExtension } from "@editor-components/basic";
import { definePlugin, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { Plugin } from "prosemirror-state";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { defineImage, type MediaUpload, uploadMedia } from "../src";
import { uploadsOf } from "../src/plugin";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => vi.useRealTimers());
const made: string[] = [];
const revoked: string[] = [];
beforeAll(() => {
  URL.createObjectURL = () => (made.push(`blob:${made.length}`), `blob:${made.length - 1}`);
  URL.revokeObjectURL = (url) => void revoked.push(url);
});

test("uploadMedia whose block a filter refuses (a length limit, a lock) resolves false and keeps no file, object URL or presence", async () => {
  let calls = 0;
  const upload: MediaUpload = async () => (calls++, { src: "https://cdn.example/a.png" });
  // A plugin that refuses every edit, as a length limit refuses one over it.
  const locked = definePlugin(new Plugin({ filterTransaction: (tr) => !tr.docChanged }));
  const { view, select, destroy } = setup(union(defineBasicExtension(), defineImage({ upload }), locked), "<p></p>");
  select(1);
  let result: boolean | undefined;
  void uploadMedia(view, [new File(["png"], "a.png", { type: "image/png" })]).then((r) => (result = r));
  await vi.advanceTimersByTimeAsync(5_000);
  expect(calls).toBe(0);
  expect(view.state.doc.toString()).toBe("doc(paragraph)");
  expect(uploadsOf(view)?.files.size).toBe(0);
  expect(result).toBe(false);
  expect(revoked).toEqual(made);
  destroy();
});
