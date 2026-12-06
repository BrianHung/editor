import { defineNodes, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { afterEach, beforeAll, expect, test } from "vitest";
import { defineMediaBlock, insertMedia, type MediaUpload, mediaAttrs, mediaPicker, mediaUploads, replaceMedia } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

// A block of your own: an audio clip.
const audio = defineNodes({
  audio: {
    group: "block",
    content: "inline*",
    isolating: true,
    selectable: true,
    attrs: { src: { default: "" }, ...mediaAttrs },
    toDOM: () => ["figure", ["figcaption", 0]],
  },
});
const page = (upload: MediaUpload) =>
  (current = setup(union(defineBasicExtension(), audio, defineMediaBlock({ name: "audio", accept: (f) => f.type.startsWith("audio/"), upload })), "<p></p>"));

test("a node of your own becomes a media block: its picker opens when it goes in, and closes as the selection leaves", () => {
  const { view, doc, run, select } = page(async () => ({ src: "https://cdn.example/a.mp3" }));
  select(1);
  run(insertMedia("audio"));
  expect(doc()).toBe("doc(audio, paragraph)");
  expect(mediaPicker(view.state)).toBe(0);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  expect(mediaPicker(view.state)).toBeNull();
});

test("a file that fails to upload leaves its block as it was", async () => {
  const { view, run, select } = page(() => Promise.reject(new Error("offline")));
  select(1);
  run(insertMedia("audio", { src: "https://cdn.example/old.mp3" }));
  const pending = replaceMedia(view, 0, new File(["mp3"], "new.mp3", { type: "audio/mpeg" }));
  expect(mediaUploads(view.state)).toEqual([0]);
  expect(await pending).toBe(false);
  expect(mediaUploads(view.state)).toEqual([]);
  expect(view.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/old.mp3");
});
