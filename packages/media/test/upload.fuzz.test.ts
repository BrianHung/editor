import { basicSetup } from "@editor-components/basic";
import { Compartment, type EditorMode, StateEffect, mode, plugin, undo, union } from "@editor-components/core";

import { setup } from "@editor-components/test-utils";
import { history } from "@editor-components/extensions/history";
import { type Node, Slice } from "prosemirror-model";
import { Plugin, Selection, TextSelection } from "prosemirror-state";
import { beforeAll, expect, test, vi } from "vitest";
import { type Action, fuzz, numbers, pick, random } from "../../../test/fuzz/kit";
import { file, image, uploadPresence, type MediaUploader, mediaBlock, type UploadPresence, type UploadPresenceEntry } from "../src";
import { mediaUploadAt } from "../src/upload";
import { uploadsOf } from "../src/media-view";
import { remoteEffect } from "@editor-components/core/binding";

// Uploads into media blocks, whatever happens meanwhile. New uploads, replacements, copies pasted
// (through the clipboard's HTML or as a slice), retries, links given in place of a file, lines
// pasted in a caption, a mode that can't edit and a filter that refuses every edit, with each
// upload finishing or failing at any point. Throughout:
//
// - what can't edit (the "comment" and "view" modes) starts no upload, and a refused upload
//   resolves false, keeping no file, object URL or block;
// - a replacement that says it uploaded put its file in, whatever the mode is by then;
// - a link given for a block takes its upload's marker off whole;
// - lines pasted in a caption stay in it: the blocks around it are as many as before.
//
// And once every upload is done, on the uploader's own page: no block, copies included, is left
// marked uploading or "stale"; only a failed upload's block keeps its marker; no block holds a preview's
// `blob:` address; and a file block's name is its file's, never an abandoned replacement's.

const made: string[] = [];
const revoked: string[] = [];
beforeAll(() => {
  URL.createObjectURL = () => (made.push(`blob:${made.length}`), `blob:${made.length - 1}`);
  URL.revokeObjectURL = (url) => void revoked.push(url);
});

const CDN = "https://cdn.example/";
const PAGE = `<div data-node="file"><a href="${CDN}old.pdf" download="old.pdf">old.pdf</a></div><figure data-node="image"><img src="${CDN}a.png"><figcaption>note</figcaption></figure><p></p><p>end</p>`;
const MODES: EditorMode[] = ["edit", "edit", "comment", "view"];
const KINDS = ["upload", "replace", "copy", "settle", "settle", "mode", "retry", "link", "caption"] as const;

function generate(seed: number): Action[] {
  const next = random(seed);
  return Array.from({ length: 20 }, () => ({ kind: pick(KINDS, next())!, at: numbers(next, 3) }));
}

/** Each media block: its position and node. */
function blocksOf(doc: Node) {
  const out: { pos: number; node: Node }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "image" || node.type.name === "file") out.push({ pos, node });
    return node.isBlock && !node.isTextblock && node.type.name !== "image";
  });
  return out;
}

/** Positions in the page's paragraphs, where an upload can be put. */
function lines(doc: Node) {
  const out: number[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "paragraph") for (let i = 0; i <= node.content.size; i++) out.push(pos + 1 + i);
    return node.type.name !== "image";
  });
  return out;
}

async function execute(actions: Action[]) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
  const calls: { done: boolean; finish: () => void; fail: () => void }[] = [];
  const upload: MediaUploader = (file) =>
    new Promise((resolve, reject) => {
      const call = { done: false, finish: () => resolve({ src: CDN + file.name }), fail: () => reject(new Error("offline")) };
      calls.push(call);
    });
  let locked = false;
  const lock = plugin.of(new Plugin({ filterTransaction: (tr) => !(locked && tr.docChanged) }));
  const ed = setup(union(basicSetup(), image({ upload }), file({ upload }), mode({ mode: "edit" }), lock), PAGE);
  const { view } = ed;
  const errors: string[] = [];
  const fail = (message: string) => errors.push(`${message}:\n${view.state.doc}`);
  let editorMode: EditorMode = "edit";
  let files = 0;
  let linked = 0;
  let held: Slice | null = null;
  const editable = () => editorMode === "edit";
  const tick = () => vi.advanceTimersByTimeAsync(16);
  try {
    for (const { kind, at } of actions) {
      const [a = 0, b = 0, c = 0] = at;
      let refused = false;
      const blocks = blocksOf(view.state.doc);
      const block = pick(blocks, a);
      const before = { calls: calls.length, made: made.length, doc: view.state.doc, files: uploadsOf(view)?.files.size };
      const name = `f${files++}.${b < 0.5 ? "png" : "pdf"}`;
      const file = new File(["x"], name, { type: name.endsWith("png") ? "image/png" : "application/pdf" });
      if (kind === "upload") {
        // One upload in five meets a filter that refuses its block, as a length limit or a lock refuses an edit.
        refused = b > 0.8;
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pick(lines(view.state.doc), c)!)));
        locked = refused;
        const done = mediaBlock.upload(view, [file]);
        locked = false;
        if (refused)
          void done.then((taken) => {
            if (taken) fail("an upload a filter refused said it was taken");
            if (uploadsOf(view)?.files.size !== before.files) fail("a refused upload kept its file");
            if (made.slice(before.made).some((url) => !revoked.includes(url))) fail("a refused upload kept its preview's object URL");
            if (!view.state.doc.eq(before.doc)) fail("a refused upload changed the page");
          });
      } else if (kind === "replace" && block) {
        const startedAt = linked;
        void mediaBlock.replace(view, file, block.pos).then((uploaded) => {
          if (uploaded && linked === startedAt && !blocksOf(view.state.doc).some(({ node }) => node.attrs.src === CDN + name))
            fail(`replacing with ${name} said it uploaded, but no block holds it`);
        });
      } else if (kind === "copy" && block) {
        // Pasted now, or taken now and pasted at the next copy: after its upload is over, maybe.
        const taken = view.state.doc.slice(block.pos, block.pos + block.node.nodeSize);
        if (!held && c > 0.7) held = taken;
        else {
          const slice = held ?? taken;
          held = null;
          if (b < 0.5) {
            // ⌘C ⌘V: through the clipboard's HTML, as ProseMirror always pastes.
            const { dom } = view.serializeForClipboard(slice);
            view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc)));
            view.pasteHTML(dom.innerHTML, Object.assign(new Event("paste"), { clipboardData: null }) as unknown as ClipboardEvent);
          } else view.dispatch(view.state.tr.replace(view.state.doc.content.size, view.state.doc.content.size, slice));
        }
      } else if (kind === "settle") {
        const call = pick(
          calls.filter((call) => !call.done),
          a,
        );
        if (call) {
          call.done = true;
          if (b < 0.6) call.finish();
          else call.fail();
        }
      } else if (kind === "mode") {
        editorMode = pick(MODES, a)!;
        mode.set(editorMode)(view.state, view.dispatch);
      } else if (kind === "retry" && block) void mediaBlock.retryUpload(view, block.pos);
      else if (kind === "link" && block?.node.type.name === "image") {
        linked++;
        // A mode that can't edit refuses the link's transaction, though the command applies.
        if (mediaBlock.setLink(`${CDN}link${linked}.png`, { pos: block.pos })(view.state, view.dispatch) && editable()) {
          const node = view.state.doc.nodeAt(block.pos);
          if (node?.attrs.upload != null || node?.attrs.uploadName != null) fail("a link given for an uploading block left its upload's marker");
        }
      } else if (kind === "caption" && block?.node.type.name === "image" && block.node.content.size) {
        const count = { blocks: blocks.length, top: view.state.doc.childCount };
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, block.pos + 1 + Math.floor(c * block.node.content.size))));
        // Lines from anywhere, or code from VS Code, which says its language beside them.
        const data: Record<string, string> = b < 0.5 ? { "text/plain": "a = 1\nb = 2" } : { "vscode-editor-data": '{"mode":"python"}', "text/plain": "a = 1" };
        const event = Object.assign(new Event("paste"), { clipboardData: { getData: (type: string) => data[type] ?? "" } }) as unknown as ClipboardEvent;
        if (!view.someProp("handlePaste", (f) => f(view, event, Slice.empty, false))) view.pasteText(data["text/plain"]!, event);
        if (blocksOf(view.state.doc).length !== count.blocks || view.state.doc.childCount !== count.top) fail("lines pasted in a caption split its block");
      }
      await tick();
      if ((!editable() || refused) && (kind === "upload" || kind === "replace" || kind === "retry") && calls.length > before.calls)
        fail(`${kind} started an upload in the "${editorMode}" mode${refused ? ", refused" : ""}`);
      if (errors.length) throw new Error(errors.join("\n\n"));
    }
    // Every upload done, on the uploader's own page.
    for (const [i, call] of calls.entries()) if (!call.done) (i % 2 ? call.fail : call.finish)();
    // An image's size is measured before it goes in, for at most 250ms.
    await vi.advanceTimersByTimeAsync(1000);
    for (const { pos, node } of blocksOf(view.state.doc)) {
      const status = mediaUploadAt(view.state, pos)?.status ?? null;
      const { src, upload: marker, name } = node.attrs;
      const where = `the ${node.type.name} at ${pos} (${status}, ${JSON.stringify(node.attrs)})`;
      if (status !== null && status !== "failed") fail(`${where} is left ${status}`);
      if (marker != null && status !== "failed") fail(`${where} keeps a marker only a failed upload keeps`);
      if (typeof src === "string" && src.startsWith("blob:")) fail(`${where} holds a preview's address`);
      // A failed one holds what it can retry; one done holds its file.
      if (status === null && node.type.name === "file" && src !== `${CDN}${name}`) fail(`${where} holds a file that isn't its name's`);
    }
    if (errors.length) throw new Error(errors.join("\n\n"));
  } finally {
    ed.destroy();
    vi.useRealTimers();
  }
}

fuzz("uploads settle into every copy, never start where nothing can edit, and leave no block marked, previewing or misnamed", {
  runs: 150,
  generate,
  execute,
});

// What the fuzzer can't reach: undo, another peer's presence, and a paste's files beside its HTML.

test("a second successful replacement undoes in one step", async () => {
  // a second replacement that succeeds undoes back to the block's own file, in one step
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
  const finishes: ((src: string) => void)[] = [];
  const upload: MediaUploader = () => new Promise((resolve) => finishes.push((src) => resolve({ src })));
  const { view, destroy } = setup(union(basicSetup(), file({ upload })), PAGE);
  view.dispatch(history.isolate(view.state.tr));
  const pdf = (name: string) => new File(["%PDF"], name, { type: "application/pdf" });
  void mediaBlock.replace(view, pdf("first.pdf"), 0);
  await vi.advanceTimersByTimeAsync(16);
  const second = mediaBlock.replace(view, pdf("second.pdf"), 0);
  await vi.advanceTimersByTimeAsync(16);
  finishes[1]!(`${CDN}second.pdf`);
  expect(await second).toBe(true);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: `${CDN}second.pdf`, name: "second.pdf" });
  undo(view.state, view.dispatch);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: `${CDN}old.pdf`, name: "old.pdf", upload: null });
  destroy();
  vi.useRealTimers();
});

test("a swapped uploadPresence is the one used", async () => {
  // uploadPresence swapped in a compartment (a facet value, as `swap` allows) is the one heard and told
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  const room = (entries: UploadPresenceEntry[]) => {
    const listeners = new Set<() => void>();
    const presence: UploadPresence = {
      publish: () => {},
      get: () => entries,
      subscribe: (changed) => (listeners.add(changed), () => listeners.delete(changed)),
    };
    return { presence, listeners };
  };
  // The first room says another peer is uploading u1; the room swapped in says nobody is.
  const first = room([{ id: "u1", status: "uploading" }]);
  const second = room([]);
  const slot = Compartment.define("slot");
  const { view, destroy } = setup(union(basicSetup(), image(), slot.of(uploadPresence.of(first.presence))), ({ doc, p }) => doc(p()));
  await flush();
  const imageNode = view.state.schema.nodes.image!.create({ upload: "u1", uploadName: "a.png" });
  view.dispatch(StateEffect.add(view.state.tr.insert(0, imageNode), remoteEffect.of(true)));
  expect(mediaUploadAt(view.state, 0)?.status).toBe("uploading");
  view.dispatch(StateEffect.add(view.state.tr, slot.reconfigure(uploadPresence.of(second.presence))));
  await flush();
  for (const listener of second.listeners) listener();
  await flush();
  expect(second.listeners.size).toBe(1);
  expect(mediaUploadAt(view.state, 0)?.status).toBe("stale");
  destroy();
});

// Word, Excel, PowerPoint and Numbers on macOS (and Google Sheets in Chrome) put a PNG picture of
// the copied text beside its HTML, which Chrome lists in `clipboardData.files`.
test("office-app text with a picture pastes as text", () => {
  const ed = setup(union(basicSetup(), image({ upload: async () => ({ src: `${CDN}x.png` }) })), ({ doc, p }) => doc(p()));
  const html = '<html><body><p class="MsoNormal"><span lang="EN-US">Quarterly numbers</span></p></body></html>';
  const clipboardData = {
    files: [new File(["png"], "image.png", { type: "image/png" })],
    types: ["text/html", "text/plain", "Files"],
    getData: (t: string) => (t === "text/html" ? html : t === "text/plain" ? "Quarterly numbers" : ""),
  };
  const taken = ed.view.someProp("handlePaste", (f) => f(ed.view, { clipboardData } as unknown as ClipboardEvent, Slice.empty, false));
  expect(taken).toBeFalsy();
  ed.destroy();
});
