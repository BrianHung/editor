import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { collabPeers, type Peer, setup } from "@editor-components/test-utils";
import { closeHistory, redo, undo } from "prosemirror-history";
import { Slice } from "prosemirror-model";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import {
  defineFile,
  defineImage,
  defineVideo,
  type MediaUpload,
  type MediaUploadOptions,
  mediaUploadAt,
  replaceMedia,
  retryMediaUpload,
  uploadMedia,
} from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

/** An upload the test answers: each call waits for `finish` or `fail`, and keeps its options. */
function controlled() {
  const calls: (MediaUploadOptions & { file: File; finish: (src: string) => void; fail: () => void })[] = [];
  const upload: MediaUpload = (file, options) =>
    new Promise((resolve, reject) => calls.push({ ...options, file, finish: (src) => resolve({ src }), fail: () => reject(new Error("offline")) }));
  return { upload, calls };
}

const pdf = () => new File(["%PDF"], "report.pdf", { type: "application/pdf" });
const png = (name = "chart.png") => new File(["png"], name, { type: "image/png" });
const page = (upload: MediaUpload, content = "<p></p>") =>
  (current = setup(union(defineBasicExtension(), defineImage({ upload }), defineVideo({ upload }), defineFile({ upload })), content));

test("pasted files go in at once, in order, as the block that takes each; each shows its file and progress, then takes its address", async () => {
  const { upload, calls } = controlled();
  const { view, doc, select } = page(upload, "<p>Above</p><p></p>");
  select(8);
  const clipboardData = { files: [png(), pdf(), new File(["mp4"], "clip.mp4", { type: "video/mp4" })], getData: () => "" };
  expect(view.someProp("handlePaste", (f) => f(view, { clipboardData } as unknown as ClipboardEvent, Slice.empty))).toBe(true);
  // In place of the empty line, which stays below for the next words.
  expect(doc()).toBe('doc(paragraph("Above"), image, file, video, paragraph)');
  expect(view.state.doc.child(2).attrs).toMatchObject({ name: "report.pdf", size: 4, src: "" });
  expect(mediaUploadAt(view.state, 7)).toEqual({ status: "uploading", local: true, preview: "blob:preview", progress: null });

  calls[0]!.onProgress({ loaded: 1, total: 2 });
  expect(mediaUploadAt(view.state, 7)?.progress).toBe(0.5);
  calls[0]!.finish("https://cdn.example/chart.png");
  await vi.waitFor(() => expect(view.state.doc.child(1).attrs).toMatchObject({ src: "https://cdn.example/chart.png", upload: null }));
  expect(mediaUploadAt(view.state, 7)).toBeNull();
  // The others are still on their way.
  expect(view.state.doc.child(2).attrs.upload).toBeTruthy();
});

test("a failed upload keeps its block, marked failed here only; Retry uploads the same file again", async () => {
  const { upload, calls } = controlled();
  const { view, select } = page(upload);
  select(1);
  const first = uploadMedia(view, [pdf()]);
  calls[0]!.fail();
  await first;
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "", name: "report.pdf", upload: null });
  expect(mediaUploadAt(view.state, 0)).toMatchObject({ status: "failed", local: true, preview: "blob:preview" });

  const retry = retryMediaUpload(view, 0);
  expect(calls[1]!.file).toBe(calls[0]!.file);
  expect(mediaUploadAt(view.state, 0)?.status).toBe("uploading");
  calls[1]!.finish("https://cdn.example/report.pdf");
  expect(await retry).toBe(true);
  expect(view.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/report.pdf");
});

test("replacing a block's file is one undo step that gives back the old file, name and address together", async () => {
  const { upload, calls } = controlled();
  const { view, run } = page(upload, '<div data-file><a href="https://cdn.example/old.pdf" download="old.pdf">old.pdf</a></div><p>hi</p>');
  view.dispatch(closeHistory(view.state.tr));
  const done = replaceMedia(view, pdf(), 0);
  calls[0]!.finish("https://cdn.example/report.pdf");
  await done;
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/report.pdf", name: "report.pdf", upload: null });
  run(undo);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/old.pdf", name: "old.pdf", upload: null });
});

test("undo takes out a block still uploading and stops its upload; a finished one comes back on redo with its address", async () => {
  const { upload, calls } = controlled();
  const { view, doc, run, select } = page(upload);
  select(1);
  void uploadMedia(view, [png("a.png")]);
  calls[0]!.finish("https://cdn.example/a.png");
  await vi.waitFor(() => expect(view.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/a.png"));
  run(undo);
  expect(doc()).toBe("doc(paragraph)");
  run(redo);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/a.png", upload: null });

  view.dispatch(closeHistory(view.state.tr));
  select(view.state.doc.content.size - 1);
  void uploadMedia(view, [png("b.png")]);
  expect(calls[1]!.signal.aborted).toBe(false);
  run(undo);
  expect(calls[1]!.signal.aborted).toBe(true);
  expect(view.state.doc.childCount).toBe(2);
});

test("another peer sees a block that is uploading as uploading, not empty, and then its address", async () => {
  const { upload, calls } = controlled();
  const extension = union(defineBasicExtension(), defineFile({ upload }));
  const { peers, sync } = collabPeers("<p></p>", { ada: extension, ben: extension });
  const [ada, ben] = peers as [Peer, Peer];
  // Ada uploads in her editor.
  const view = new EditorView(document.createElement("div"), {
    state: ada.state,
    dispatchTransaction: (tr) => view.updateState((ada.state = view.state.apply(tr))),
  });
  void uploadMedia(view, [pdf()]);
  sync();
  expect(ben.state.doc.firstChild!.attrs).toMatchObject({ name: "report.pdf", src: "" });
  expect(mediaUploadAt(ben.state, 0)).toEqual({ status: "uploading", local: false, preview: null, progress: null });

  calls[0]!.finish("https://cdn.example/report.pdf");
  await vi.waitFor(() => expect(ada.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/report.pdf"));
  view.updateState(ada.state);
  sync();
  expect(mediaUploadAt(ben.state, 0)).toBeNull();
  expect(ben.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/report.pdf");
  view.destroy();
});
