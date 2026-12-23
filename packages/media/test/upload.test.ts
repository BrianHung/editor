import { type EditorMode, StateEffect, type Extension, mode, union } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { collabPeers, type Peer, setup } from "@editor-components/test-utils";
import { redo, undo } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { Slice } from "prosemirror-model";
import { type EditorState, NodeSelection, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { mediaUploadAt } from "../src/upload";
import { uploadFailed, uploadProgress, uploadRetried } from "../src/upload-state";
import {
  file,
  image,
  uploadPresence,
  video,
  type MediaUploader,
  type MediaUploadOptions,
  mediaBlock,
  type UploadPresence,
  type UploadPresenceEntry,
} from "../src";
import { remoteEffect } from "@editor-components/core/binding";

let current: { destroy(): void } | undefined;
/** What failed uploads told the page, through `window.onerror`. */
let failures: unknown[] = [];
// Time is the test's: a frame, a grace period or ten minutes pass when it says.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
  failures = [];
  window.onerror = (_message, _source, _line, _column, error) => (failures.push(error), true);
});
afterEach(() => {
  current?.destroy();
  current = undefined;
  window.onerror = null;
  vi.useRealTimers();
});
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

/** An upload the test answers: each call waits for `finish` or `fail`, and keeps its options. */
function controlled() {
  const calls: (MediaUploadOptions & { file: File; finish: (src: string) => void; fail: () => void })[] = [];
  const upload: MediaUploader = (file, options) =>
    new Promise((resolve, reject) => calls.push({ ...options, file, finish: (src) => resolve({ src }), fail: () => reject(new Error("offline")) }));
  return { upload, calls };
}

const pdf = () => new File(["%PDF"], "report.pdf", { type: "application/pdf" });
const png = (name = "chart.png") => new File(["png"], name, { type: "image/png" });
const kinds = (upload: MediaUploader) => union(basicSetup(), image({ upload }), video({ upload }), file({ upload }));
const page = (upload: MediaUploader, content: Parameters<typeof setup>[1] = ({ doc, p }) => doc(p()), extra?: Extension) => {
  const editor = setup(extra ? union(kinds(upload), extra) : kinds(upload), content);
  current = editor;
  return editor;
};
/** Let pending promises settle and the uploads' batch write, which it does by the next frame. */
const settled = () => vi.advanceTimersByTimeAsync(16);

/**
 * Presence in memory, as a Yjs awareness keeps it: each peer's own list of uploads, which the
 * others read while both are online. A peer offline reads nothing (`null`), and isn't read.
 */
function presenceRoom() {
  const lists = new Map<string, readonly UploadPresenceEntry[]>();
  const offline = new Set<string>();
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of [...listeners]) listener();
  };
  return {
    lists,
    peer: (name: string): UploadPresence => ({
      publish(uploads) {
        lists.set(name, uploads);
        changed();
      },
      get: () => (offline.has(name) ? null : [...lists].flatMap(([peer, list]) => (peer === name || offline.has(peer) ? [] : list))),
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    }),
    online(name: string, on: boolean) {
      if (on) offline.delete(name);
      else offline.add(name);
      changed();
    },
    /** A peer's presence ends: it closed the page, or timed out. */
    leave(name: string) {
      lists.delete(name);
      changed();
    },
  };
}

/** Peers Ada and Ben, each with an editor on their state, as a binding keeps them, and presence between them. */
function twoEditors(upload: MediaUploader, room = presenceRoom()) {
  const extension = (name: string) => union(kinds(upload), uploadPresence.of(room.peer(name)));
  const { peers, sync } = collabPeers(({ doc, p }) => doc(p()), { ada: extension("ada"), ben: extension("ben") });
  const views = (peers as [Peer, Peer]).map((peer) => {
    const view: EditorView = new EditorView(document.createElement("div"), {
      state: peer.state,
      dispatchTransaction: (tr) => view.updateState((peer.state = view.state.apply(tr))),
    });
    return view;
  });
  const [ada, ben] = views as [EditorView, EditorView];
  const editors = {
    ada,
    ben,
    room,
    /** Send what each wrote, and draw what each got. */
    sync() {
      sync();
      for (const [i, view] of views.entries()) if (!view.isDestroyed && view.state !== peers[i]!.state) view.updateState(peers[i]!.state);
    },
    destroy() {
      for (const view of views) if (!view.isDestroyed) view.destroy();
    },
  };
  current = editors;
  return editors;
}

test("pasted files go in at once in order with progress", async () => {
  // pasted files go in at once, in order, as the block that takes each; each shows its file and progress, then takes its address
  const { upload, calls } = controlled();
  const { view, doc, select } = page(upload, ({ doc, p }) => doc(p("Above"), p()));
  select(8);
  const clipboardData = { files: [png(), pdf(), new File(["mp4"], "clip.mp4", { type: "video/mp4" })], getData: () => "" };
  expect(view.someProp("handlePaste", (f) => f(view, { clipboardData } as unknown as ClipboardEvent, Slice.empty, false))).toBe(true);
  // In place of the empty line, which stays below for the next words.
  expect(doc()).toBe('doc(paragraph("Above"), image, file, video, paragraph)');
  expect(view.state.doc.child(2).attrs).toMatchObject({ name: "report.pdf", size: 4, src: "", uploadName: "report.pdf" });
  expect(mediaUploadAt(view.state, 7)).toEqual({ status: "uploading", local: true, name: "chart.png", preview: "blob:preview", progress: null });

  calls[0]!.onProgress({ loaded: 1, total: 2 });
  await settled();
  expect(mediaUploadAt(view.state, 7)?.progress).toBe(0.5);
  calls[0]!.finish("https://cdn.example/chart.png");
  await settled();
  expect(view.state.doc.child(1).attrs).toMatchObject({ src: "https://cdn.example/chart.png", upload: null, uploadName: null });
  expect(mediaUploadAt(view.state, 7)).toBeNull();
  // The others are still on their way.
  expect(view.state.doc.child(2).attrs.upload).toBeTruthy();
});

test("an upload on an empty line takes the line's place", () => {
  // a file uploaded on an empty line with text below goes in place of the line, as insertMedia's block does
  const { upload } = controlled();
  const { view, doc, select } = page(upload, ({ doc, p }) => doc(p(), p("Next")));
  select(1);
  void mediaBlock.upload(view, [png(), pdf()]);
  expect(doc()).toBe('doc(image, file, paragraph("Next"))');
});

test("the document waits for each upload to finish", async () => {
  // while files upload, the document doesn't change: nothing is written until each is done
  const { upload, calls } = controlled();
  const { view, select } = page(upload);
  select(1);
  void mediaBlock.upload(view, [png()]);
  const doc = view.state.doc;
  calls[0]!.onProgress({ loaded: 1, total: 4 });
  await settled();
  expect(mediaUploadAt(view.state, 0)?.progress).toBe(0.25);
  vi.advanceTimersByTime(10 * 60_000);
  expect(view.state.doc).toBe(doc);
});

test("a failed upload keeps its block and can retry", async () => {
  // a failed upload keeps its block, still marked, with Retry on its uploader's page; Retry uploads the same file again
  const { upload, calls } = controlled();
  const { view, select } = page(upload);
  select(1);
  const first = mediaBlock.upload(view, [pdf()]);
  const doc = view.state.doc;
  calls[0]!.fail();
  await first;
  // Failing writes nothing: the block was marked, and stays so.
  expect(view.state.doc).toBe(doc);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "", name: "report.pdf", uploadName: "report.pdf" });
  expect(mediaUploadAt(view.state, 0)).toMatchObject({ status: "failed", local: true, preview: "blob:preview" });
  // Why it failed is kept, and told to the page rather than swallowed.
  expect(mediaUploadAt(view.state, 0)?.error).toEqual(new Error("offline"));
  expect(failures).toEqual([new Error("offline")]);

  const retry = mediaBlock.retryUpload(view, 0);
  await settled();
  expect(calls[1]?.file).toBe(calls[0]!.file);
  expect(mediaUploadAt(view.state, 0)?.status).toBe("uploading");
  calls[1]!.finish("https://cdn.example/report.pdf");
  expect(await retry).toBe(true);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/report.pdf", upload: null, uploadName: null });
});

test("replacing a file is one undo step", async () => {
  // replacing a block's file is one undo step that gives back the old file, name and address together
  const { upload, calls } = controlled();
  const { view, run } = page(upload, '<div data-node="file"><a href="https://cdn.example/old.pdf" download="old.pdf">old.pdf</a></div><p>hi</p>');
  view.dispatch(history.isolate(view.state.tr));
  const done = mediaBlock.replace(view, pdf(), 0);
  await settled();
  expect(calls).toHaveLength(1);
  calls[0]!.finish("https://cdn.example/report.pdf");
  expect(await done).toBe(true);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/report.pdf", name: "report.pdf", upload: null });
  run(undo);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/old.pdf", name: "old.pdf", upload: null });
});

test("a replacement that fails gives the block back what it had", async () => {
  const { upload, calls } = controlled();
  const { view } = page(upload, '<div data-node="file"><a href="https://cdn.example/old.pdf" download="old.pdf">old.pdf</a></div><p>hi</p>');
  const done = mediaBlock.replace(view, pdf(), 0);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ name: "report.pdf", upload: expect.any(String) });
  await settled();
  expect(calls).toHaveLength(1);
  calls[0]!.fail();
  expect(await done).toBe(false);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/old.pdf", name: "old.pdf", upload: null, uploadName: null });
  expect(mediaUploadAt(view.state, 0)).toMatchObject({ status: "failed", local: true });
});

test("two drops upload together, landing in one transaction", async () => {
  // two drops at once upload side by side, and what they say lands in one transaction
  const { upload, calls } = controlled();
  const { view, doc, select } = page(upload);
  select(1);
  const a = mediaBlock.upload(view, [png("a.png")], { pos: 1 });
  const b = mediaBlock.upload(view, [png("b.png")], { pos: view.state.doc.content.size });
  await settled();
  expect(calls).toHaveLength(2);
  // The one at the end leaves a line below it to write on.
  expect(doc()).toBe("doc(image, paragraph, image, paragraph)");
  const dispatch = vi.spyOn(view, "dispatch");
  calls[0]!.onProgress({ loaded: 1, total: 2 });
  calls[1]!.onProgress({ loaded: 1, total: 4 });
  await settled();
  expect(dispatch).toHaveBeenCalledTimes(1);
  calls[0]!.finish("https://cdn.example/a.png");
  calls[1]!.finish("https://cdn.example/b.png");
  expect(await Promise.all([a, b])).toEqual([true, true]);
  expect(dispatch).toHaveBeenCalledTimes(2);
  expect([view.state.doc.child(0).attrs.src, view.state.doc.child(2).attrs.src]).toEqual(["https://cdn.example/a.png", "https://cdn.example/b.png"]);
});

test("deleting a block stops its upload", async () => {
  // deleting a block mid-upload stops its upload, even one that doesn't listen to its signal
  const { view, select } = page(() => new Promise(() => {}));
  select(1);
  const done = mediaBlock.upload(view, [png()]);
  mediaBlock.removeAt(0)(view.state, view.dispatch);
  expect(await done).toBe(true);
  expect(view.state.doc.toString()).toBe("doc(paragraph)");
});

test("undo stops an upload; redo restarts it", async () => {
  // undo takes out a block still uploading and stops it; redo brings it back uploading the same file, which then goes in
  const { upload, calls } = controlled();
  const { view, doc, run, select } = page(upload);
  select(1);
  void mediaBlock.upload(view, [png("a.png")]);
  await settled();
  expect(calls).toHaveLength(1);
  run(undo);
  expect(doc()).toBe("doc(paragraph)");
  expect(calls[0]!.signal.aborted).toBe(true);

  run(redo);
  expect(mediaUploadAt(view.state, 0)).toMatchObject({ status: "uploading", local: true, name: "a.png" });
  await settled();
  expect(calls).toHaveLength(2);
  expect(calls[1]!.file).toBe(calls[0]!.file);
  calls[1]!.finish("https://cdn.example/a.png");
  await settled();
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/a.png", upload: null });
});

/** Whether any plugin's state holds a `File`, however deep: a state is data, and files are the view's. */
function holdsFile(state: EditorState): boolean {
  const seen = new Set<unknown>();
  const visit = (value: unknown): boolean => {
    if (value instanceof File) return true;
    if (!value || typeof value !== "object" || seen.has(value) || value instanceof Node) return false;
    seen.add(value);
    const entries = value instanceof Map ? [...value.values()] : Object.values(value);
    return entries.some(visit);
  };
  return state.plugins.some((plugin) => visit(plugin.getState(state)));
}

test("files live beside the view, never in the state", async () => {
  // no file is in the editor's state: uploading, failed, or stopped for redo, the file is beside the view
  const { upload, calls } = controlled();
  const { view, run, select } = page(upload);
  select(1);
  void mediaBlock.upload(view, [png("a.png"), pdf()]);
  await settled();
  expect(calls).toHaveLength(2);
  expect(holdsFile(view.state)).toBe(false);
  calls[1]!.fail();
  await settled();
  expect(holdsFile(view.state)).toBe(false);
  run(undo);
  expect(holdsFile(view.state)).toBe(false);
  // Stopped for redo, it still has its file: redo uploads the same one.
  run(redo);
  await settled();
  expect(calls.length).toBeGreaterThan(2);
  expect(calls[2]!.file).toBe(calls[0]!.file);
  expect(holdsFile(view.state)).toBe(false);
});

test("a finished upload undoes and redoes with its address", async () => {
  const { upload, calls } = controlled();
  const { view, doc, run, select } = page(upload);
  select(1);
  const done = mediaBlock.upload(view, [png("a.png")]);
  await settled();
  expect(calls).toHaveLength(1);
  calls[0]!.finish("https://cdn.example/a.png");
  await done;
  run(undo);
  expect(doc()).toBe("doc(paragraph)");
  run(redo);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/a.png", upload: null });
});

test("a binding's undo returns the block to its uploader", async () => {
  // a block brought back by the binding (y-prosemirror's own undo and redo) is the uploader's again: running, or with its address
  const { upload, calls } = controlled();
  const { view, select } = page(upload);
  select(1);
  void mediaBlock.upload(view, [png("a.png"), png("b.png")]);
  await settled();
  expect(calls).toHaveLength(2);
  // The blocks as they went in: what the binding's redo brings back, keeping nothing set outside its history.
  const wentIn = [view.state.doc.child(0), view.state.doc.child(1)];
  calls[1]!.finish("https://cdn.example/b.png");
  await settled();
  expect(view.state.doc.child(1).attrs.src).toBe("https://cdn.example/b.png");

  const fromBinding = (tr: Transaction) => view.dispatch(StateEffect.add(tr, remoteEffect.of(true)));
  fromBinding(view.state.tr.delete(0, view.state.doc.child(0).nodeSize + view.state.doc.child(1).nodeSize));
  expect(calls[0]!.signal.aborted).toBe(true);
  fromBinding(view.state.tr.insert(0, wentIn));
  // b had finished: it takes its address again. a starts over with its file.
  expect(view.state.doc.child(1).attrs).toMatchObject({ src: "https://cdn.example/b.png", upload: null });
  expect(mediaUploadAt(view.state, 0)).toMatchObject({ status: "uploading", local: true, name: "a.png" });
  await settled();
  expect(calls).toHaveLength(3);
  expect(calls[2]!.file).toBe(calls[0]!.file);
  calls[2]!.finish("https://cdn.example/a.png");
  await settled();
  expect(view.state.doc.child(0).attrs).toMatchObject({ src: "https://cdn.example/a.png", upload: null });
});

test("uploads finish in every mode, never as suggestions", async () => {
  // in every mode, an upload under way still puts its address in, and never as a suggestion
  for (const editorMode of ["suggest", "comment", "view"] satisfies EditorMode[]) {
    const { upload, calls } = controlled();
    const { view, select, destroy } = setup(union(kinds(upload), mode({ mode: "edit" })), ({ doc, p }) => doc(p()));
    select(1);
    const done = mediaBlock.upload(view, [png()]);
    await settled();
    expect(calls).toHaveLength(1);
    mode.set(editorMode)(view.state, view.dispatch);
    calls[0]!.finish("https://cdn.example/chart.png");
    expect(await done).toBe(true);
    expect(view.state.doc.firstChild!.attrs, editorMode).toMatchObject({ src: "https://cdn.example/chart.png", upload: null, uploadName: null });
    destroy();
  }
});

test("in the comment and view modes, nothing uploads", async () => {
  for (const editorMode of ["comment", "view"] satisfies EditorMode[]) {
    const { upload, calls } = controlled();
    const { view, destroy } = setup(union(kinds(upload), mode({ mode: editorMode })), ({ doc, p }) => doc(p()));
    expect(await mediaBlock.upload(view, [png()])).toBe(false);
    expect(view.state.doc.toString()).toBe("doc(paragraph)");
    expect(calls).toHaveLength(0);
    destroy();
  }
});

test("upload presence spans before and briefly after", async () => {
  // an upload is in its uploader's presence before its block reaches anyone, and leaves it a moment after it is over
  const { upload, calls } = controlled();
  const room = presenceRoom();
  const sent: string[] = [];
  const ada = room.peer("ada");
  const { view, select } = page(
    upload,
    ({ doc, p }) => doc(p()),
    uploadPresence.of({ ...ada, publish: (uploads) => (sent.push(view.state.doc.toString()), ada.publish(uploads)) }),
  );
  select(1);
  const done = mediaBlock.upload(view, [png()]);
  // Sent while the document was as it was before the block.
  expect(sent).toEqual(["doc(paragraph)"]);
  const id = view.state.doc.firstChild!.attrs.upload;
  expect(room.lists.get("ada")).toEqual([{ id, status: "uploading" }]);
  calls[0]!.finish("https://cdn.example/chart.png");
  await done;
  expect(room.lists.get("ada")).toEqual([{ id, status: "uploading" }]);
  vi.advanceTimersByTime(5_000);
  expect(room.lists.get("ada")).toEqual([]);
});

test("peers see an uploading block, then its address", async () => {
  // another peer sees a block that is uploading as uploading, with the file's name, and then its address
  const { upload, calls } = controlled();
  const { ada, ben, sync } = twoEditors(upload);
  const done = mediaBlock.upload(ada, [pdf()]);
  sync();
  await settled();
  expect(mediaUploadAt(ben.state, 0)).toEqual({ status: "uploading", local: false, name: "report.pdf", preview: null, progress: null });
  expect(ben.state.doc.firstChild!.attrs).toMatchObject({ name: "report.pdf", src: "" });

  calls[0]!.finish("https://cdn.example/report.pdf");
  await done;
  sync();
  expect(mediaUploadAt(ben.state, 0)).toBeNull();
  expect(ben.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/report.pdf");
});

test("peers see a failed upload with Remove", async () => {
  const { upload, calls } = controlled();
  const { ada, ben, sync } = twoEditors(upload);
  const done = mediaBlock.upload(ada, [png("photo.png")]);
  sync();
  calls[0]!.fail();
  await done;
  await settled();
  expect(mediaUploadAt(ben.state, 0)).toMatchObject({ status: "failed", local: false, name: "photo.png" });
  expect(mediaUploadAt(ada.state, 0)).toMatchObject({ status: "failed", local: true });
  mediaBlock.removeAt(0)(ben.state, ben.dispatch);
  sync();
  expect(ada.state.doc.toString()).toBe("doc(paragraph)");
});

test("peers see an abandoned upload as unfinished", async () => {
  // an upload whose uploader leaves (its presence ends) shows the others it didn't finish, with Remove
  const { upload } = controlled();
  const { ada, ben, sync, room } = twoEditors(upload);
  void mediaBlock.upload(ada, [png("photo.png")]);
  sync();
  await settled();
  expect(mediaUploadAt(ben.state, 0)?.status).toBe("uploading");
  ada.destroy();
  await settled();
  expect(room.lists.get("ada")).toEqual([]);
  await settled();
  expect(mediaUploadAt(ben.state, 0)).toMatchObject({ status: "stale", name: "photo.png" });
  mediaBlock.removeAt(0)(ben.state, ben.dispatch);
  expect(ben.state.doc.toString()).toBe("doc(paragraph)");
});

test("an offline peer shows no false unfinished state", async () => {
  // a peer offline keeps what it knew: no false 'didn't finish' while it can't see the others, and the file once it's back
  const { upload, calls } = controlled();
  const { ada, ben, sync, room } = twoEditors(upload);
  const done = mediaBlock.upload(ada, [png("photo.png")]);
  sync();
  await settled();
  expect(mediaUploadAt(ben.state, 0)?.status).toBe("uploading");
  room.online("ben", false);
  vi.advanceTimersByTime(10 * 60_000);
  await Promise.resolve();
  expect(mediaUploadAt(ben.state, 0)?.status).toBe("uploading");

  calls[0]!.finish("https://cdn.example/photo.png");
  await done;
  // Back: presence (which no longer lists it, past the grace) and the document arrive in either order.
  vi.advanceTimersByTime(10_000);
  room.online("ben", true);
  await settled();
  expect(mediaUploadAt(ben.state, 0)?.status).toBe("stale");
  sync();
  expect(mediaUploadAt(ben.state, 0)).toBeNull();
  expect(ben.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/photo.png");
});

test("finished uploads linger in presence briefly", async () => {
  // a finished upload stays in presence a moment, so a peer that gets presence before the document never sees it unfinished
  const { upload, calls } = controlled();
  const { ada, ben, sync, room } = twoEditors(upload);
  const done = mediaBlock.upload(ada, [png("photo.png")]);
  sync();
  calls[0]!.finish("https://cdn.example/photo.png");
  await done;
  await Promise.resolve();
  // Presence went out; the document hasn't yet.
  expect(room.lists.get("ada")).toEqual([{ id: ben.state.doc.firstChild!.attrs.upload, status: "uploading" }]);
  expect(mediaUploadAt(ben.state, 0)?.status).toBe("uploading");
  sync();
  expect(mediaUploadAt(ben.state, 0)).toBeNull();
  vi.advanceTimersByTime(5_000);
  await settled();
  expect(room.lists.get("ada")).toEqual([]);
});

test("an orphaned upload opens as unfinished", async () => {
  // a page opened on a document with an upload nobody runs (closed mid-upload, then reloaded) shows it unfinished
  const stuck = '<figure><img src=""></figure><p></p>';
  const marked = (view: EditorView) =>
    view.dispatch(view.state.tr.setNodeMarkup(0, null, { ...view.state.doc.firstChild!.attrs, upload: "x", uploadName: "a.png" }));
  // Alone, with no presence: nothing else can be uploading it.
  const alone = page(async () => ({ src: "" }), stuck);
  marked(alone.view);
  expect(mediaUploadAt(alone.view.state, 0)).toEqual({ status: "stale", local: false, name: "a.png", preview: null, progress: null });
  alone.destroy();

  // With presence: uploading until presence has said, then unfinished when nobody lists it.
  const room = presenceRoom();
  let ready = false;
  const { view } = page(async () => ({ src: "" }), stuck, uploadPresence.of({ ...room.peer("me"), get: () => (ready ? [] : null) }));
  marked(view);
  expect(mediaUploadAt(view.state, 0)?.status).toBe("uploading");
  ready = true;
  room.online("me", true);
  await settled();
  expect(mediaUploadAt(view.state, 0)?.status).toBe("stale");
});

test("uploads survive reconfiguration and stop on close", async () => {
  // an upload goes on when the editor's plugins change (a compartment reconfigured), and stops when it closes
  const { upload, calls } = controlled();
  const { view, select } = page(upload);
  select(1);
  void mediaBlock.upload(view, [pdf()]);
  await settled();
  expect(calls).toHaveLength(1);
  view.updateState(view.state.reconfigure({ plugins: [...view.state.plugins] }));
  await Promise.resolve();
  expect(calls).toHaveLength(1);
  expect(calls[0]!.signal.aborted).toBe(false);
  calls[0]!.finish("https://cdn.example/report.pdf");
  await settled();
  expect(view.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/report.pdf");

  void mediaBlock.upload(view, [pdf()], { pos: view.state.doc.content.size });
  await settled();
  expect(calls).toHaveLength(2);
  view.destroy();
  await Promise.resolve();
  expect(calls[1]!.signal.aborted).toBe(true);
});

test("upload effects in one transaction apply in order", async () => {
  // each of a transaction's effects is read, in order: an upload failed then retried in one transaction is uploading, retried then failed has failed
  const { upload, calls } = controlled();
  const { view, select } = page(upload);
  select(1);
  const first = mediaBlock.upload(view, [pdf()]);
  calls[0]!.fail();
  await first;
  const id = view.state.doc.firstChild!.attrs.upload as string;
  view.dispatch(StateEffect.add(view.state.tr, uploadFailed.of({ id, error: null }), uploadRetried.of(id)));
  expect(mediaUploadAt(view.state, 0)?.status).toBe("uploading");
  view.dispatch(StateEffect.add(view.state.tr, uploadRetried.of(id), uploadFailed.of({ id, error: null })));
  expect(mediaUploadAt(view.state, 0)?.status).toBe("failed");
});

test("two editors from one extension each keep their own uploads", async () => {
  const { upload, calls } = controlled();
  const extension = kinds(upload);
  const a = setup(extension, ({ doc, p }) => doc(p()));
  const b = setup(extension, ({ doc, p }) => doc(p()));
  a.select(1);
  b.select(1);
  void mediaBlock.upload(a.view, [png()]);
  expect(calls.length).toBe(1);
  expect(mediaUploadAt(a.view.state, 0)?.status).toBe("uploading");
  expect(b.view.state.doc.firstChild!.type.name).toBe("paragraph");
  calls[0]!.finish("https://cdn.example/chart.png");
  await settled();
  expect(a.view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/chart.png", upload: null });
  expect(mediaUploadAt(b.view.state, 0)).toBeNull();
  a.view.destroy();
  b.view.destroy();
});

test("the later of two progress effects holds", async () => {
  const { upload, calls } = controlled();
  const { view, select } = page(upload);
  select(1);
  void mediaBlock.upload(view, [pdf()]);
  await settled();
  expect(calls.length).toBe(1);
  const id = view.state.doc.firstChild!.attrs.upload as string;
  view.dispatch(StateEffect.add(view.state.tr, uploadProgress.of({ id, progress: 0.25 }), uploadProgress.of({ id, progress: 0.5 })));
  expect(mediaUploadAt(view.state, 0)?.progress).toBe(0.5);
});

test("a file pasted on a selected block goes after it", async () => {
  // a file pasted on a selected block goes after it, and one that ends the page leaves a line below it
  const { upload } = controlled();
  const { view, doc } = page(upload, '<p>x</p><figure data-node="image"><img src="https://cdn.example/1.png"></figure><p>y</p>');
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)));
  void mediaBlock.upload(view, [png()]);
  expect(doc()).toBe('doc(paragraph("x"), image, image, paragraph("y"))');
  expect(view.state.doc.child(1).attrs.src).toBe("https://cdn.example/1.png");
  const end = page(upload, ({ doc, p }) => doc(p("text")));
  end.select(5);
  void mediaBlock.upload(end.view, [png()]);
  expect(end.doc()).toBe('doc(paragraph("text"), image, paragraph)');
});
