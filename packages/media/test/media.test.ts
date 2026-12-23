import { nodeSpecs, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { mediaBlock, type MediaMeasureOptions, type MediaSize, type MediaUploader } from "../src";
import { mediaPickerOf } from "#internal";
import { mediaUploadAt } from "../src/upload";

let current: ReturnType<typeof setup> | undefined;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => {
  current?.destroy();
  vi.useRealTimers();
});
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

// A block of your own: an audio clip.
const audio = nodeSpecs.of({
  audio: {
    group: "block",
    content: "inline*",
    isolating: true,
    selectable: true,
    attrs: { src: { default: "" }, ...mediaBlock.attrs, upload: { default: null } },
    toDOM: () => ["figure", ["figcaption", 0]],
  },
});
const page = (upload: MediaUploader, measure?: (src: string, options: MediaMeasureOptions) => Promise<MediaSize | null>) =>
  (current = setup(
    union(basicSetup(), audio, mediaBlock({ name: "audio", accept: (f) => f.type.startsWith("audio/"), link: (src) => ({ src }), upload, measure })),
    ({ doc, p }) => doc(p()),
  ));

test("a custom media node opens and closes its picker", () => {
  // a node of your own becomes a media block: its picker opens when it goes in, and closes as the selection leaves
  const { view, doc, run, select } = page(async () => ({ src: "https://cdn.example/a.mp3" }));
  select(1);
  run(mediaBlock.insert("audio"));
  expect(doc()).toBe("doc(audio, paragraph)");
  expect(mediaPickerOf(view.state)).toBe(0);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  expect(mediaPickerOf(view.state)).toBeNull();
});

test("setMediaLink targets whichever picker is open", () => {
  // setMediaLink, made once and run twice, gives the link to the block whose picker is open each time
  const { view, run, select } = page(async () => ({ src: "" }));
  select(1);
  run(mediaBlock.insert("audio"));
  run(mediaBlock.insert("audio"));
  const link = mediaBlock.setLink("https://cdn.example/a.mp3");
  run(mediaBlock.openPickerAt(0));
  run(link);
  const second = view.state.doc.child(0).nodeSize;
  run(mediaBlock.openPickerAt(second));
  run(link);
  expect([view.state.doc.child(0).attrs.src, view.state.doc.child(1).attrs.src]).toEqual(["https://cdn.example/a.mp3", "https://cdn.example/a.mp3"]);
});

test("a failed replacement leaves the block unchanged", async () => {
  const { view, run, select } = page(() => Promise.reject(new Error("offline")));
  select(1);
  run(mediaBlock.insert("audio", { src: "https://cdn.example/old.mp3" }));
  const pending = mediaBlock.replace(view, new File(["mp3"], "new.mp3", { type: "audio/mpeg" }), 0);
  expect(mediaUploadAt(view.state, 0)?.status).toBe("uploading");
  expect(await pending).toBe(false);
  expect(mediaUploadAt(view.state, 0)?.status).toBe("failed");
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/old.mp3", upload: null });
});

test("a source without a shape is measured once", async () => {
  // a source given without its shape is measured, and keeps its box: its shape, and its width when it has none
  const measure = vi.fn(async () => ({ width: 640, height: 360 }));
  const { view, run, select } = page(async () => ({ src: "" }), measure);
  select(1);
  run(mediaBlock.insert("audio"));
  run(mediaBlock.setLink("https://cdn.example/a.mp3"));
  await vi.runAllTimersAsync();
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ aspectRatio: 1.7778, width: 640 });
  expect(measure).toHaveBeenCalledTimes(1);
  expect(measure).toHaveBeenCalledWith("https://cdn.example/a.mp3", expect.objectContaining({ ownerDocument: document }));
  const [[, options]] = measure.mock.calls as unknown as [[string, MediaMeasureOptions]];
  expect(options.signal.aborted).toBe(false);
  // Another source is measured again; a width of its own stays.
  run(mediaBlock.setLink("https://cdn.example/b.mp3", { attrs: { width: 200 }, pos: 0 }));
  await vi.runAllTimersAsync();
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ aspectRatio: 1.7778, width: 200 });
  expect(measure).toHaveBeenCalledTimes(2);
});

test("a failing source is measured only once", async () => {
  // a source that doesn't load is measured once: typing in its block's caption doesn't measure it again
  const measure = vi.fn(async () => null);
  const { view, run, select, type } = page(async () => ({ src: "" }), measure);
  select(1);
  run(mediaBlock.insert("audio", { src: "https://cdn.example/broken.mp3" }));
  await vi.runAllTimersAsync();
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
  type("abc");
  await vi.runAllTimersAsync();
  expect(view.state.doc.firstChild!.textContent).toBe("abc");
  expect(measure).toHaveBeenCalledTimes(1);
});

test("naturalWidth keeps shape and no width", async () => {
  // naturalWidth: a measured source, linked or uploaded, keeps its shape and no width, so it shows at its own size
  const measure = vi.fn(async () => ({ width: 640, height: 360 }));
  const { view, run, select } = (current = setup(
    union(
      basicSetup(),
      audio,
      mediaBlock({
        name: "audio",
        accept: (f) => f.type.startsWith("audio/"),
        link: (src) => ({ src }),
        upload: async () => ({ src: "https://cdn.example/up.mp3" }),
        measure,
        naturalWidth: true,
      }),
    ),
    ({ doc, p }) => doc(p()),
  ));
  select(1);
  run(mediaBlock.insert("audio"));
  run(mediaBlock.setLink("https://cdn.example/a.mp3"));
  await vi.runAllTimersAsync();
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ aspectRatio: 1.7778, width: null });
  view.dispatch(view.state.tr.delete(0, view.state.doc.content.size));
  expect(await mediaBlock.upload(view, [new File(["mp3"], "a.mp3", { type: "audio/mpeg" })], { pos: 0 })).toBe(true);
  await vi.runAllTimersAsync();
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/up.mp3", aspectRatio: 1.7778, width: null });
});

test("a link on an empty line becomes a file block", () => {
  // a link pasted on an empty line becomes a file's block before a block that takes links has it; off an empty line the text has it
  const card = nodeSpecs.of({ card: { group: "block", atom: true, attrs: { url: { default: "" } }, toDOM: () => ["div"] } });
  const { view, doc, select } = (current = setup(
    union(
      basicSetup(),
      audio,
      card,
      mediaBlock({ name: "audio", fileURL: (url) => url.endsWith(".mp3") }),
      mediaBlock({
        name: "card",
        source: "url",
        pasteLink: (view, url) => mediaBlock.insert("card", { url })(view.state, view.dispatch),
      }),
    ),
    ({ doc, p }) => doc(p(), p("text")),
  ));
  const paste = (text: string) =>
    view.someProp("handlePaste", (f) =>
      f(view, { clipboardData: { files: [], getData: (t: string) => (t === "text/plain" ? text : "") } } as unknown as ClipboardEvent, Slice.empty, false),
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
