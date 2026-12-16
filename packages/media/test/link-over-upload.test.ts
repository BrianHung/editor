import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { defineImage, setMediaLink, uploadMedia } from "../src";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => vi.useRealTimers());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

test("a link given in place of an upload takes the upload's marker off whole: its id and its file's name", async () => {
  const { view, select, destroy } = setup(union(defineBasicExtension(), defineImage({ upload: () => new Promise(() => {}) })), "<p></p>");
  select(1);
  void uploadMedia(view, [new File(["png"], "secret-draft.png", { type: "image/png" })]);
  await vi.advanceTimersByTimeAsync(16);
  expect(setMediaLink("https://cdn.example/x.png", { pos: 0 })(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/x.png", upload: null, uploadName: null });
  destroy();
});
