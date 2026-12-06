import { defineNodes, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { setup } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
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

test("a link pasted on an empty line becomes a file's block before a block that takes links has it; off an empty line the text has it", () => {
  const card = defineNodes({ card: { group: "block", atom: true, attrs: { url: { default: "" } }, toDOM: () => ["div"] } });
  const { view, doc, select } = (current = setup(
    union(
      defineBasicExtension(),
      audio,
      card,
      defineMediaBlock({ name: "audio", fileURL: (url) => url.endsWith(".mp3") }),
      defineMediaBlock({
        name: "card",
        source: "url",
        pasteLink: (view, url) => insertMedia("card", { url })(view.state, view.dispatch),
      }),
    ),
    "<p></p><p>text</p>",
  ));
  const paste = (text: string) =>
    view.someProp("handlePaste", (f) =>
      f(view, { clipboardData: { files: [], getData: (t: string) => (t === "text/plain" ? text : "") } } as unknown as ClipboardEvent, Slice.empty),
    );
  select(1);
  expect(paste("https://cdn.example/a.mp3")).toBe(true);
  expect(doc()).toBe('doc(audio, paragraph("text"))');
  select(view.state.doc.content.size - 1);
  expect(paste("https://example.com/page")).toBeFalsy();
  view.dispatch(view.state.tr.insert(view.state.doc.content.size, view.state.schema.nodes.paragraph!.create()));
  select(view.state.doc.content.size - 1);
  expect(paste("https://example.com/page")).toBe(true);
  expect(doc()).toBe('doc(audio, paragraph("text"), card, paragraph)');
});
