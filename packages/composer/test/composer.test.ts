import { type CompletionSource, autocompletion } from "@editor-components/autocomplete";
import { Command, Compartment, StateEffect, type Extension, keymap, Prec, undo, union } from "@editor-components/core";
import { addTransactionListener, recordTransactions } from "@editor-components/core/binding";

import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { attachText } from "../src/view";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import type { MediaUploader } from "@editor-components/media";
import { type ComposerSettings, type ComposerHandlers, composerOf, type ComposerOptions, composer, type SentMessage } from "../src";

let current: ReturnType<typeof setup> | undefined;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => {
  current?.destroy();
  vi.useRealTimers();
});

// jsdom measures no text; ProseMirror asks whether the caret is on the text's first or last line.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

// jsdom has no object URLs: a preview is a name, and letting one go is counted.
const revoked: string[] = [];
beforeAll(() => {
  URL.createObjectURL = (file: Blob) => `blob:${file instanceof File ? file.name : ""}`;
  URL.revokeObjectURL = (url: string) => void revoked.push(url);
  // Nor `Blob.text`, which a text file is read with.
  Blob.prototype.text ??= function (this: Blob) {
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(this);
    });
  };
});

/** What a test's box is: its tray and edit mode, and what it calls. */
type BoxOptions = ComposerHandlers & Pick<ComposerOptions, "attachments"> & { editing?: boolean };

/** How the app shows the box, in a compartment of the test's own, as an app without React holds it. */
const settings = Compartment.define("settings");
let shown: ComposerSettings = {};
/** Show the box another way, over how it is shown now: a swap, not an edit. */
const configure = (config: ComposerSettings) => settings.reconfigure(composer.settings.of((shown = { ...shown, ...config })));
/** Dispatch `effect` in a transaction of its own. */
const swap = (view: EditorView, effect: StateEffect<unknown>) => view.dispatch(StateEffect.add(view.state.tr, effect));

/** A box in an editor of its own: `composer` beside the text's extensions, connected to `handlers`. */
function box({ attachments, editing, ...handlers }: BoxOptions = {}, ...more: Extension[]) {
  shown = { editing };
  current = setup(
    union(composer({ attachments }), settings.of(composer.settings.of(shown)), basicSetup(), ...more),
    editing ? "<p>first draft</p>" : undefined,
  );
  composer.connect(current.view, handlers);
  return current;
}

/** Let a send's promise, and the plugin view hearing of it, settle. */
const settle = () => vi.runAllTimersAsync();

const sender = () => vi.fn((_: SentMessage): unknown => undefined);
const texts = (onSend: ReturnType<typeof sender>) => onSend.mock.calls.map(([message]) => composer.messageText(message.doc));

test("Enter sends, Shift+Enter breaks, empty Enter does nothing", async () => {
  // Enter sends the text and empties the box; Shift+Enter starts a line; Enter in an empty box does nothing
  const onSend = sender();
  const { view, type, press } = box({ onSend });
  expect(press("Enter")).toBe(true);
  type("hello");
  press("Shift-Enter");
  type("world");
  expect(view.state.doc.childCount).toBe(2);
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual(["hello\nworld"]);
  expect(onSend.mock.calls[0]?.[0].doc.childCount).toBe(2);
  expect(composer.isEmpty(view.state)).toBe(true);
  expect(view.state.doc.textContent).toBe("");
});

test("⌘Enter sends too by default", async () => {
  const onSend = sender();
  const { type, press } = box({ onSend });
  type("one");
  press("Mod-Enter");
  await settle();
  expect(texts(onSend)).toEqual(["one"]);
});

test("Enter while an IME composes never sends", async () => {
  const onSend = sender();
  const { view, type, press } = box({ onSend });
  type("にほん");
  view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
  expect(view.composing).toBe(true);
  press("Enter");
  press("Mod-Enter");
  await settle();
  expect(onSend).not.toHaveBeenCalled();
  expect(view.state.doc.textContent).toBe("にほん");
  view.dom.dispatchEvent(new CompositionEvent("compositionend", { data: "" }));
  expect(view.composing).toBe(false);
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual(["にほん"]);
});

test("a pending send blocks other sends until it lands", async () => {
  let land = () => {};
  const onSend = sender().mockImplementation(() => new Promise<void>((resolve) => (land = resolve)));
  const { view, type, press } = box({ onSend });
  type("first");
  press("Enter");
  await settle();
  expect(composer.isSending(view.state)).toBe(true);
  // The box is free to type in, but the next message waits.
  type("second");
  expect(composer.isSendable(view.state)).toBe(false);
  press("Enter");
  await settle();
  expect(onSend).toHaveBeenCalledTimes(1);
  expect(view.state.doc.textContent).toBe("second");
  land();
  await settle();
  expect(composer.isSending(view.state)).toBe(false);
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual(["first", "second"]);
});

test("a failed send returns to an untouched box", async () => {
  const onSend = sender().mockImplementation(() => Promise.reject(new Error("offline")));
  const { view, type, press } = box({ onSend });
  type("lost");
  press("Enter");
  expect(view.state.doc.textContent).toBe("");
  await settle();
  expect(view.state.doc.textContent).toBe("lost");
  expect(composer.isSending(view.state)).toBe(false);

  let fail = () => {};
  onSend.mockImplementation(() => new Promise((_, reject) => (fail = () => reject(new Error("offline")))));
  press("Enter");
  type("newer");
  fail();
  await settle();
  expect(view.state.doc.textContent).toBe("newer");
});

test("a send that throws is the host's to report", async () => {
  // onSendError hears what onSend threw, with the message; without it, development logs it
  const onSend = sender().mockImplementation(() => {
    throw new TypeError("send is not a function");
  });
  const onSendError = vi.fn();
  const { type, press } = box({ onSend, onSendError });
  type("hi");
  press("Enter");
  await settle();
  expect(onSendError).toHaveBeenCalledTimes(1);
  expect(onSendError.mock.calls[0]?.[0]).toBeInstanceOf(TypeError);
  expect(composer.messageText(onSendError.mock.calls[0]![1].doc)).toBe("hi");
  current?.destroy();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const again = box({ onSend });
  again.type("hi");
  again.press("Enter");
  await settle();
  expect(warn.mock.calls.some(([text]) => String(text).includes("composer/send-failed"))).toBe(true);
  warn.mockRestore();
});

test("editing: send saves and keeps the text; Escape cancels", async () => {
  const onSend = sender();
  const onCancel = vi.fn();
  const { view, press } = box({ onSend, onCancel, editing: true });
  expect(composerOf(view.state)?.editing).toBe(true);
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual(["first draft"]);
  expect(view.state.doc.textContent).toBe("first draft");
  press("Escape");
  expect(onCancel).toHaveBeenCalledTimes(1);
});

test("Escape is the editor's own outside an edit", () => {
  const onCancel = vi.fn();
  const { press } = box({ onCancel });
  expect(press("Escape")).toBe(false);
  expect(onCancel).not.toHaveBeenCalled();
});

/** An upload the test drives: each call waits until `land` or `fail` settles it, and says its progress meanwhile. */
function uploads() {
  const calls: { file: File; signal: AbortSignal; progress: (loaded: number) => void; land: (src: string) => void; fail: () => void }[] = [];
  const upload = vi.fn<MediaUploader>(
    (file, { onProgress, signal }) =>
      new Promise((resolve, reject) =>
        calls.push({
          file,
          signal,
          progress: (loaded) => onProgress({ loaded, total: 100 }),
          land: (src) => resolve({ src }),
          fail: () => reject(new Error("offline")),
        }),
      ),
  );
  return { upload, calls };
}

const file = (name: string, type = "text/plain") => new File(["hello"], name, { type });
const statuses = (state: Parameters<typeof composer.attachmentsOf>[0]) => composer.attachmentsOf(state).map((a) => `${a.name} ${a.status}`);

test("files go in the tray and upload with progress", async () => {
  // files go in the tray, not the text, and upload as they go: progress, then where they went
  const { upload, calls } = uploads();
  const { view, run } = box({ attachments: true, upload });
  expect(composerOf(view.state)?.attachments).toEqual([]);
  expect(run(composer.addAttachments([file("a.txt"), file("b.png", "image/png")]))).toBe(true);
  expect(view.state.doc.textContent).toBe("");
  expect(statuses(view.state)).toEqual(["a.txt uploading", "b.png uploading"]);
  // The state holds what describes each file; the file and an image's preview are the view's.
  const [a, b] = composer.attachmentsOf(view.state);
  expect(b).toMatchObject({ name: "b.png", type: "image/png", size: 5 });
  expect(Object.values(b ?? {}).some((v) => v instanceof File)).toBe(false);
  expect(composer.attachmentFilesOf(view)?.get(b?.id ?? "")?.preview).toBe("blob:b.png");
  expect(composer.attachmentFilesOf(view)?.get(a?.id ?? "")).toMatchObject({ preview: null, file: { name: "a.txt" } });
  expect(composer.isEmpty(view.state)).toBe(false);
  await settle();
  expect(calls.map((c) => c.file.name)).toEqual(["a.txt", "b.png"]);
  // Progress is not state: a tick makes no transaction, and the store beside the view has it.
  const before = view.state;
  calls[0]?.progress(42.4);
  expect(view.state).toBe(before);
  expect(composer.uploadProgressOf(view)?.get(composer.attachmentsOf(view.state)[0]?.id ?? "")).toBe(0.42);
  // Nothing of it is in the editor's state: no plugin's state is a store to subscribe to.
  expect(view.state.plugins.some((p) => Object.values(p.getState(view.state) ?? {}).some((v) => typeof v === "object" && v !== null && "subscribe" in v))).toBe(
    false,
  );
  calls[0]?.land("https://files/a");
  await settle();
  expect(statuses(view.state)).toEqual(["a.txt done", "b.png uploading"]);
  expect(composer.attachmentsOf(view.state)[0]?.src).toBe("https://files/a");
});

test("send waits for uploads, then carries and clears files", async () => {
  const { upload, calls } = uploads();
  const onSend = sender();
  const { view, run, press } = box({ onSend, attachments: true, upload });
  run(composer.addAttachments([file("notes.txt")]));
  await settle();
  // A file alone is a message, but not until it is in.
  expect(composer.isSendable(view.state)).toBe(false);
  press("Enter");
  expect(onSend).not.toHaveBeenCalled();
  calls[0]?.land("https://files/notes");
  await settle();
  press("Enter");
  await settle();
  const message = onSend.mock.calls[0]?.[0];
  expect(message && composer.messageText(message.doc)).toBe("");
  expect(message?.attachments.map((a) => [a.file.name, a.src])).toEqual([["notes.txt", "https://files/notes"]]);
  expect(composer.attachmentsOf(view.state)).toEqual([]);
  // Sent, the file leaves the view: it is the app's now.
  await settle();
  expect(composer.attachmentFilesOf(view)?.get(message?.attachments[0]?.id ?? "")).toBeNull();
  expect(composer.isEmpty(view.state)).toBe(true);
});

test("a send that fails brings its files back with its text", async () => {
  const onSend = sender().mockImplementation(() => Promise.reject(new Error("offline")));
  const { view, run, type, press } = box({ onSend, attachments: true });
  run(composer.addAttachments([file("a.txt")]));
  await settle();
  // With no upload, a file is ready as it goes in.
  expect(statuses(view.state)).toEqual(["a.txt done"]);
  type("see attached");
  press("Enter");
  expect(composer.attachmentsOf(view.state)).toEqual([]);
  await settle();
  expect(view.state.doc.textContent).toBe("see attached");
  expect(statuses(view.state)).toEqual(["a.txt done"]);
});

test("removing a file stops its upload; retry restarts it", async () => {
  const { upload, calls } = uploads();
  const { view, run } = box({ attachments: true, upload });
  run(composer.addAttachments([file("a.png", "image/png"), file("b.txt")]));
  await settle();
  const [a, b] = composer.attachmentsOf(view.state);
  expect(run(composer.removeAttachment(a?.id ?? ""))).toBe(true);
  expect(calls[0]?.signal.aborted).toBe(true);
  expect(revoked).toContain("blob:a.png");
  expect(statuses(view.state)).toEqual(["b.txt uploading"]);
  // Only a failed upload can be retried.
  expect(composer.retryAttachment(b?.id ?? "")(view.state)).toBe(false);
  calls[1]?.fail();
  await settle();
  expect(statuses(view.state)).toEqual(["b.txt failed"]);
  expect(composer.isSendable(view.state)).toBe(false);
  expect(run(composer.retryAttachment(b?.id ?? ""))).toBe(true);
  await settle();
  expect(calls.length).toBe(3);
  calls[2]?.land("https://files/b");
  await settle();
  expect(statuses(view.state)).toEqual(["b.txt done"]);
  expect(composer.removeAttachment("gone")(view.state)).toBe(false);
});

test("without a tray, files can't be attached", () => {
  const { view, run } = box();
  expect(run(composer.addAttachments([file("a.txt")]))).toBe(false);
  expect(composer.attachmentsOf(view.state)).toEqual([]);
});

test("a menu takes Enter first: it picks, and nothing is sent", async () => {
  const onSend = sender();
  const people: CompletionSource = (ctx) => {
    const at = ctx.trigger("@");
    return at && { from: at.from, queryFrom: at.queryFrom, options: [{ label: "Ada", apply: "Ada " }] };
  };
  const { view, type, press } = box({ onSend }, autocompletion({ sources: [people] }));
  type("hi @a");
  await settle();
  press("Enter");
  await settle();
  expect(view.state.doc.textContent).toBe("hi Ada ");
  expect(onSend).not.toHaveBeenCalled();
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual(["hi Ada"]);
});

test("sendOnEnter: Enter and ⌘Enter send, as with no behaviour", async () => {
  const onSend = sender();
  const { type, press } = box({ onSend }, composer.sendOnEnter());
  type("a");
  press("Enter");
  await settle();
  type("b");
  press("Mod-Enter");
  await settle();
  expect(texts(onSend)).toEqual(["a", "b"]);
});

test("sendOnModEnter: ⌘Enter sends, and Enter is the text's", async () => {
  const onSend = sender();
  const { view, type, press } = box({ onSend }, composer.sendOnModEnter());
  type("one");
  press("Enter");
  type("two");
  expect(view.state.doc.childCount).toBe(2);
  expect(onSend).not.toHaveBeenCalled();
  press("Mod-Enter");
  await settle();
  expect(texts(onSend)).toEqual(["one\ntwo"]);
});

test("newLineOnShiftEnter breaks a line or continues a list", () => {
  const onSend = sender();
  const { view, type, press } = box({ onSend }, composer.newLineOnShiftEnter());
  type("a");
  press("Shift-Enter");
  expect(view.state.doc.childCount).toBe(2);
  type("- one");
  press("Shift-Enter");
  type("two");
  expect(view.state.doc.lastChild?.type.name).toBe("bullet_list");
  expect(view.state.doc.lastChild?.childCount).toBe(2);
  expect(onSend).not.toHaveBeenCalled();
});

test("sendOnModEnter with newLineOnEnter: Enter breaks a line", async () => {
  // sendOnModEnter with newLineOnEnter: Enter and Shift+Enter start a line, in a list the next item
  const onSend = sender();
  const { view, type, press } = box({ onSend }, composer.sendOnModEnter(), composer.newLineOnEnter());
  type("one");
  press("Enter");
  type("two");
  press("Shift-Enter");
  expect(view.state.doc.childCount).toBe(3);
  type("- x");
  press("Enter");
  type("y");
  expect(view.state.doc.lastChild?.type.name).toBe("bullet_list");
  expect(view.state.doc.lastChild?.childCount).toBe(2);
  expect(onSend).not.toHaveBeenCalled();
  press("Mod-Enter");
  await settle();
  expect(texts(onSend)).toEqual(["one\ntwo\nx\ny"]);
});

test("composer.cancelOnEscape: Escape cancels an edit", () => {
  const onCancel = vi.fn();
  const { press } = box({ onCancel, editing: true }, composer.cancelOnEscape());
  expect(press("Escape")).toBe(true);
  expect(onCancel).toHaveBeenCalledTimes(1);
});

test("continueListOnSend continues lists, sends outside them", async () => {
  // continueListOnSend: in a list Enter starts the next item and leaves the list from an empty one; out of one it sends
  const onSend = sender();
  const { view, type, press } = box({ onSend }, composer.continueListOnSend());
  type("- one");
  press("Enter");
  type("two");
  press("Shift-Enter");
  press("Enter");
  expect(view.state.doc.child(0).childCount).toBe(2);
  expect(view.state.doc.lastChild?.type.name).toBe("paragraph");
  expect(onSend).not.toHaveBeenCalled();
  type("after");
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual(["one\ntwo\nafter"]);
});

test("editLastOnArrowUp: ↑ in an empty box edits the last", async () => {
  // editLastOnArrowUp: ↑ in an empty box edits the last message; with text it is the caret's
  const onEditLast = vi.fn();
  const { view, type, press } = box({ onEditLast }, composer.editLastOnArrowUp());
  type("draft");
  // With text, editLast doesn't apply, so ↑ goes on to the caret.
  expect(composer.editLast(view.state, undefined, view)).toBe(false);
  view.dispatch(view.state.tr.delete(0, view.state.doc.content.size));
  expect(press("ArrowUp")).toBe(true);
  await settle();
  expect(onEditLast).toHaveBeenCalledTimes(1);
});

test("without editLastOnArrowUp, ↑ is the caret's", () => {
  const plain = box({ onEditLast: vi.fn() });
  expect(plain.press("ArrowUp")).toBe(false);
  plain.destroy();
  const { press } = box({}, composer.editLastOnArrowUp());
  expect(press("ArrowUp")).toBe(false);
});

test("recallOnArrows: ↑ and ↓ walk sent messages", async () => {
  // recallOnArrows: ↑ in an empty box brings back the messages sent from it, newest first; ↓ goes back down to an empty box
  const onSend = sender();
  const { view, type, press } = box({ onSend }, composer.recallOnArrows());
  const text = () => view.state.doc.textContent;
  // Nothing sent yet: ↑ is the caret's.
  expect(press("ArrowUp")).toBe(false);
  for (const message of ["first", "second"]) {
    type(message);
    press("Enter");
    await settle();
  }
  expect(press("ArrowUp")).toBe(true);
  expect(text()).toBe("second");
  expect(view.state.selection.from).toBe(view.state.doc.content.size - 1);
  expect(press("ArrowUp")).toBe(true);
  expect(text()).toBe("first");
  // The oldest: ↑ is the caret's.
  expect(press("ArrowUp")).toBe(false);
  expect(press("ArrowDown")).toBe(true);
  expect(text()).toBe("second");
  expect(press("ArrowDown")).toBe(true);
  expect(text()).toBe("");
  expect(press("ArrowDown")).toBe(false);
  // Changed, a message recalled is a draft: the arrows are the caret's.
  press("ArrowUp");
  type("!");
  expect(press("ArrowUp")).toBe(false);
  expect(press("ArrowDown")).toBe(false);
  expect(text()).toBe("second!");
});

test("recallOnArrows yields ↑ to the tray and to editing", async () => {
  // recallOnArrows leaves ↑ to the tray while it has files, and to the caret while editing
  const { view, type, press, run } = box({ attachments: true }, composer.recallOnArrows());
  type("sent");
  press("Enter");
  await settle();
  run(composer.addAttachments([file("a.txt")]));
  expect(press("ArrowUp")).toBe(true);
  expect(view.state.doc.textContent).toBe("");
  swap(view, configure({ editing: true }));
  run(composer.removeAttachment(composer.attachmentsOf(view.state)[0]?.id ?? ""));
  expect(press("ArrowUp")).toBe(false);
});

test("an unhandled key above the keymaps is swallowed", () => {
  // a key that does nothing above the box's keymaps is swallowed: neither a command nor the browser's own
  const { view, type, press } = box({}, Prec.high(keymap.of({ "Mod-b": () => true })));
  type("word");
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5)));
  expect(press("Mod-b")).toBe(true);
  expect(view.state.doc.toString()).toBe('doc(paragraph("word"))');
  expect(press("Mod-i")).toBe(true);
  expect(view.state.doc.toString()).toBe('doc(paragraph(em("word")))');
});

test("a behaviour's key can be moved, unbound or taken", async () => {
  // a behaviour's key is moved with bind above it, unbound with bind([]), or taken with a null key
  const onSend = sender();
  // ⌘Enter and Alt+Enter send: a bind above composer.sendOnModEnter's wins.
  const moved = box({ onSend }, composer.sendOnModEnter(), Prec.high(composer.send.keys(["Mod-Enter", "Alt-Enter"])));
  moved.type("a");
  moved.press("Enter");
  expect(moved.view.state.doc.childCount).toBe(2);
  moved.press("Alt-Enter");
  await settle();
  expect(texts(onSend)).toEqual(["a"]);
  moved.destroy();
  // Shift+Enter is no new line: the hard break below it gets the key.
  const off = box({}, composer.newLineOnShiftEnter(), Prec.high(composer.newLine.keys([])));
  off.type("a");
  off.press("Shift-Enter");
  expect(off.view.state.doc.childCount).toBe(1);
  expect(off.view.state.doc.firstChild?.lastChild?.type.name).toBe("hard_break");
  off.destroy();
  // Null takes Enter from everything below: neither send nor a new paragraph.
  const taken = box({ onSend }, Prec.highest(keymap.of({ Enter: null })));
  taken.type("b");
  expect(taken.press("Enter")).toBe(false);
  await settle();
  expect(texts(onSend)).toEqual(["a"]);
  expect(taken.view.state.doc.childCount).toBe(1);
});

test("the box reads its callbacks when it needs them", async () => {
  // what the box calls is read when it is needed: connecting again changes it, and a box with none still sends
  const first = sender();
  const second = sender();
  const { view, type, press } = box({ onSend: first });
  type("one");
  // Connected again before the send lands: the second gets it.
  press("Enter");
  const disconnect = composer.connect(view, { onSend: second });
  await settle();
  expect(texts(first)).toEqual([]);
  expect(texts(second)).toEqual(["one"]);
  disconnect();
  type("two");
  press("Enter");
  await settle();
  expect(texts(second)).toEqual(["one"]);
  expect(view.state.doc.textContent).toBe("");
});

test("swapped composer.settings change mode and placeholder live", () => {
  // composer.settings swapped in a compartment sets the edit mode and the placeholder, live, and neither is an edit
  const { view } = box();
  const placeholder = () => view.dom.querySelector("[data-placeholder]")?.getAttribute("data-placeholder") ?? null;
  expect(placeholder()).toBeNull();
  const general = composer.settings.of({ placeholder: "Message #general" });
  swap(view, settings.reconfigure(general));
  expect(placeholder()).toBe("Message #general");
  expect(view.dom.getAttribute("aria-placeholder")).toBe("Message #general");
  shown = { placeholder: "Message #general" };
  swap(view, configure({ editing: true }));
  expect(composerOf(view.state)).toMatchObject({ editing: true, placeholder: "Message #general" });
  swap(view, configure({ placeholder: null }));
  expect(placeholder()).toBeNull();
  // Not an undo step: undo has nothing to take back.
  expect(undo(view.state)).toBe(false);
  expect(view.state.doc.textContent).toBe("");
  expect(composerOf(view.state)?.editing).toBe(true);
});

test("composer's options set the box's initial state", () => {
  current = setup(union(composer({ editing: true, placeholder: "Reply", streaming: true }), basicSetup()));
  expect(composerOf(current.view.state)).toMatchObject({ editing: true, placeholder: "Reply", streaming: true });
});

test("markEmptyBlock: false keeps aria-placeholder only", () => {
  // markEmptyBlock: false keeps the placeholder as the text's aria-placeholder only, for a box that draws its own
  current = setup(union(composer({ markEmptyBlock: false, placeholder: "Message #general" }), basicSetup()));
  const { view } = current;
  expect(view.dom.getAttribute("aria-placeholder")).toBe("Message #general");
  expect(view.dom.querySelector("[data-placeholder]")).toBeNull();
});

test("composer.send run from a button sends from a list", async () => {
  // continueListOnSend is the keys' only: composer.send run another way (a button) sends from a list
  const onSend = sender();
  const { view, type, press, run } = box({ onSend }, composer.continueListOnSend());
  type("- one");
  press("Enter");
  expect(view.state.doc.child(0).childCount).toBe(2);
  type("two");
  run(composer.send);
  await settle();
  expect(texts(onSend)).toEqual(["one\ntwo"]);
});

test("sendRules hold back sends and report refusals once", async () => {
  // sendRules hold a message back from every send: a dry run only answers, and a refused send tells onRefused why, once
  const onSend = sender();
  const onRefused = vi.fn();
  const rule = vi.fn((state: import("prosemirror-state").EditorState) => (state.doc.textContent.length > 5 ? "Too long" : null));
  const { view, type, press, run } = box(
    { onSend, onRefused },
    composer.sendRule.of(rule),
    composer.sendRule.of((state) => (state.doc.textContent.length > 5 ? "Second" : null)),
  );
  // Nothing to send: no rule is asked, and nothing is refused.
  expect(composer.refusalOf(view.state)).toBeNull();
  type("far too long");
  // The first rule that gives a reason wins.
  expect(composer.refusalOf(view.state)).toBe("Too long");
  // Asked without dispatch, as a Send button asks, nothing sends and nothing is said.
  expect(composer.isSendable(view.state)).toBe(false);
  expect(composer.send(view.state, undefined, view)).toBe(true);
  await settle();
  expect(onRefused).not.toHaveBeenCalled();
  press("Enter");
  run(composer.send);
  await settle();
  expect(onRefused.mock.calls).toEqual([["Too long"], ["Too long"]]);
  expect(onSend).not.toHaveBeenCalled();
  expect(view.state.doc.textContent).toBe("far too long");
  view.dispatch(view.state.tr.delete(4, view.state.doc.content.size));
  expect(composer.refusalOf(view.state)).toBeNull();
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual(["far"]);
  expect(onRefused).toHaveBeenCalledTimes(2);
});

test("while a reply streams nothing sends; stopReply calls onStop", async () => {
  // while a reply streams, nothing sends, and composer.stopReply calls onStop; not streaming, it doesn't apply
  const onSend = sender();
  const onStop = vi.fn();
  const { view, run, type, press } = box({ onSend, onStop });
  expect(run(composer.stopReply)).toBe(false);
  swap(view, configure({ streaming: true }));
  expect(composerOf(view.state)?.streaming).toBe(true);
  type("next");
  expect(composer.isSendable(view.state)).toBe(false);
  press("Enter");
  await settle();
  expect(onSend).not.toHaveBeenCalled();
  expect(view.state.doc.textContent).toBe("next");
  expect(run(composer.stopReply)).toBe(true);
  await settle();
  expect(onStop).toHaveBeenCalledTimes(1);
  // Escape is its key, as the Stop button.
  expect(press("Escape")).toBe(true);
  await settle();
  expect(onStop).toHaveBeenCalledTimes(2);
  swap(view, configure({ streaming: false }));
  expect(composer.isSendable(view.state)).toBe(true);
  expect(press("Escape")).toBe(false);
});

test("composer.cancelEdit runs onCancel only while editing", async () => {
  const onCancel = vi.fn();
  const { view, run } = box({ onCancel });
  expect(composer.cancelEdit(view.state, undefined, view)).toBe(false);
  swap(view, configure({ editing: true }));
  expect(run(composer.cancelEdit)).toBe(true);
  await settle();
  expect(onCancel).toHaveBeenCalledTimes(1);
});

test("composer.cancelEdit runs onCancel once, never on a dry run", () => {
  // each composer.cancelEdit runs onCancel once, when the view is shown several states at once, and a dry run never
  const onCancel = vi.fn();
  const { view } = box({ onCancel });
  swap(view, configure({ editing: true }));
  let state = view.state;
  expect(composer.cancelEdit(state, undefined, view)).toBe(true);
  // Two Escapes before the view is drawn again, as React draws only the newest state.
  for (let i = 0; i < 2; i++)
    composer.cancelEdit(
      state,
      (tr) => {
        const applied = state.applyTransaction(tr);
        recordTransactions(view, state, applied);
        state = applied.state;
      },
      view,
    );
  view.updateState(state);
  view.updateState(state);
  expect(onCancel).toHaveBeenCalledTimes(2);
});

test("focusAttachments moves focus from text start to the tray", async () => {
  // composer.focusAttachments: ← or ↑ from the start of the text, with files, asks the tray for focus; bind moves it
  const { view, run, press, type } = box({ attachments: true });
  let requested = 0;
  addTransactionListener(
    view,
    ({ transactions }) => void (requested += transactions.flatMap((tr) => StateEffect.valuesOf(tr, composer.attachmentsFocusRequested)).length),
  );
  const requests = () => requested;
  // No files: the arrows are the caret's.
  expect(press("ArrowLeft")).toBe(false);
  run(composer.addAttachments([file("a.txt")]));
  await settle();
  expect(press("ArrowLeft")).toBe(true);
  expect(press("ArrowUp")).toBe(true);
  expect(requests()).toBe(2);
  // Past the start, they move the caret.
  type("hi");
  expect(press("ArrowLeft")).toBe(false);
  current?.destroy();
  const moved = box({ attachments: true }, Prec.high(composer.focusAttachments.keys(["Mod-ArrowUp"])));
  moved.run(composer.addAttachments([file("a.txt")]));
  await settle();
  expect(moved.press("ArrowLeft")).toBe(false);
  expect(moved.press("Mod-ArrowUp")).toBe(true);
});

test("without a tray, the arrows never go to one", () => {
  const { press } = box();
  expect(press("ArrowLeft")).toBe(false);
  expect(press("ArrowUp")).toBe(false);
});

test("pasted or dropped files go to onFiles or the tray", () => {
  const onFiles = vi.fn();
  const { view } = box({ attachments: true, onFiles });
  const paste = (files: File[]) => {
    const event = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", { value: { files, getData: () => "", types: ["Files"], items: [] } });
    view.dom.dispatchEvent(event);
  };
  paste([file("a.txt")]);
  expect(onFiles).toHaveBeenCalledWith([expect.objectContaining({ name: "a.txt" })]);
  expect(composer.attachmentsOf(view.state)).toEqual([]);
  composer.connect(view, {});
  paste([file("b.txt")]);
  // With no upload, a file is ready as it goes in.
  expect(statuses(view.state)).toEqual(["b.txt done"]);
});

/** Paste `text` as plain text into the box in `view`, as a browser does. */
function pasteText(view: ReturnType<typeof box>["view"], text: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
  const data: Record<string, string> = { "text/plain": text };
  Object.defineProperty(event, "clipboardData", { value: { files: [], getData: (type: string) => data[type] ?? "", types: ["text/plain"], items: [] } });
  view.dom.dispatchEvent(event);
}

test("text pasted at the threshold goes to the tray as a file", async () => {
  // text pasted at the threshold or longer goes to the tray as a file the app reads; shorter text goes in the box
  const onSend = sender();
  const { view, run } = box({ attachments: true, onSend }, composer.pasteAsAttachment({ minLength: 20 }));
  pasteText(view, "short");
  expect(view.state.doc.textContent).toBe("short");
  const long = "first line of a log\nsecond\nthird";
  pasteText(view, long);
  expect(view.state.doc.textContent).toBe("short");
  const [pasted] = composer.attachmentsOf(view.state);
  expect(pasted).toMatchObject({ name: "Pasted text.txt", type: "text/plain", size: long.length, pasted: true, status: "done" });
  expect(composer.attachmentFilesOf(view)?.get(pasted?.id ?? "")).toMatchObject({ text: long, preview: null });
  view.dispatch(view.state.tr.insertText("!"));
  run(composer.send);
  await settle();
  const [message] = onSend.mock.calls[0] ?? [];
  expect(message?.attachments.map((a) => a.text)).toEqual([long]);
  expect(await message?.attachments[0]?.file.text()).toBe(long);
});

test("a long paste stays text without a tray or under 5,000", () => {
  // without a tray, or under the default threshold of 5,000 characters, a long paste stays text
  const plain = box({}, composer.pasteAsAttachment());
  pasteText(plain.view, "x".repeat(6000));
  expect(plain.view.state.doc.textContent).toHaveLength(6000);
  current?.destroy();
  const { view } = box({ attachments: true }, composer.pasteAsAttachment());
  pasteText(view, "x".repeat(4999));
  expect(composer.attachmentsOf(view.state)).toEqual([]);
  pasteText(view, "y".repeat(5000));
  expect(composer.attachmentsOf(view.state)).toHaveLength(1);
});

test("a pasted table is measured as its Markdown for the tray", () => {
  // a table pasted into a box without tables is measured as the Markdown table it becomes: over the threshold, it goes to the tray
  const { view } = box({ attachments: true }, composer.pasteAsAttachment({ minLength: 40 }));
  const pasteHTML = (html: string) => {
    const event = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", {
      value: { files: [], getData: (type: string) => (type === "text/html" ? html : ""), types: ["text/html"], items: [] },
    });
    view.dom.dispatchEvent(event);
  };
  const table = (rows: number) => `<table>${"<tr><td>Ada</td><td>36</td></tr>".repeat(rows)}</table>`;
  // The basic set has no tables: a short one goes in as Markdown text.
  pasteHTML(table(1));
  expect(view.state.doc.textBetween(0, view.state.doc.content.size, "\n")).toBe("| Ada | 36 |\n| --- | --- |");
  expect(composer.attachmentsOf(view.state)).toEqual([]);
  pasteHTML(table(4));
  const [pasted] = composer.attachmentsOf(view.state);
  expect(pasted?.pasted).toBe(true);
  expect(composer.attachmentFilesOf(view)?.get(pasted?.id ?? "")?.text).toBe(["| Ada | 36 |", "| --- | --- |", ...Array(3).fill("| Ada | 36 |")].join("\n"));
});

test("a long paste goes to onFiles when the app keeps files", () => {
  const onFiles = vi.fn();
  const { view } = box({ attachments: true, onFiles }, composer.pasteAsAttachment({ minLength: 3 }));
  pasteText(view, "long");
  expect(onFiles).toHaveBeenCalledWith([expect.objectContaining({ name: "Pasted text.txt", size: 4 })]);
  expect(composer.attachmentsOf(view.state)).toEqual([]);
});

test("convertAttachmentToText puts a text file back in the box", async () => {
  // convertAttachmentToText puts a text file back in the box, a paragraph a line, and takes it out of the tray
  const { view, run, type } = box({ attachments: true });
  type("see ");
  expect(run(attachText("one\ntwo"))).toBe(true);
  const [pasted] = composer.attachmentsOf(view.state);
  expect(run(composer.convertAttachmentToText(pasted?.id ?? ""))).toBe(true);
  expect(composer.attachmentsOf(view.state)).toEqual([]);
  expect(view.state.doc.toString()).toBe('doc(paragraph("see one"), paragraph("two"))');
  // An image has no text to put back.
  run(composer.addAttachments([file("a.png", "image/png")]));
  expect(run(composer.convertAttachmentToText(composer.attachmentsOf(view.state)[0]?.id ?? ""))).toBe(false);
});

test("Edit in code puts the text back as code lines", () => {
  const { view, run } = (current = setup(union(composer({ attachments: true }), basicSetup()), ({ doc, pre }) => doc(pre("a"))));
  composer.connect(view, {});
  run(attachText("one\r\ntwo\rthree"));
  view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
  run(composer.convertAttachmentToText(composer.attachmentsOf(view.state)[0]?.id ?? ""));
  expect(view.state.doc.toString()).toBe('doc(code_block("aone\\ntwo\\nthree"))');
});

test("undo after Edit keeps the text", () => {
  const { view, run, type } = box({ attachments: true });
  type("see ");
  run(attachText("one\ntwo"));
  run(composer.convertAttachmentToText(composer.attachmentsOf(view.state)[0]?.id ?? ""));
  // Undo takes back what was typed before; the text from the tray stays.
  run(undo);
  expect(view.state.doc.toString()).toBe('doc(paragraph("one"), paragraph("two"))');
});

test("a long code paste goes to the tray in any extension order", () => {
  // a long paste of code from VS Code goes to the tray, whichever order the extensions come in
  const vscode = (view: import("prosemirror-view").EditorView) => {
    const event = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    const data: Record<string, string> = { "text/plain": "x = 1\n".repeat(10), "vscode-editor-data": '{"mode":"python"}' };
    Object.defineProperty(event, "clipboardData", { value: { files: [], getData: (type: string) => data[type] ?? "", types: Object.keys(data), items: [] } });
    view.dom.dispatchEvent(event);
  };
  for (const order of ["after", "before"]) {
    const paste = composer.pasteAsAttachment({ minLength: 20 });
    current = setup(
      order === "after" ? union(composer({ attachments: true }), basicSetup(), paste) : union(paste, composer({ attachments: true }), basicSetup()),
    );
    vscode(current.view);
    expect(composer.attachmentsOf(current.view.state)).toHaveLength(1);
    current.destroy();
  }
  current = undefined;
});

test("a text file over 1 MB isn't read: its text stays null", async () => {
  const { view, run } = box({ attachments: true });
  const big = new File(["x"], "big.log", { type: "text/plain" });
  Object.defineProperty(big, "size", { value: 2 << 20 });
  const read = vi.spyOn(big, "text");
  run(composer.addAttachments([big]));
  await settle();
  expect(read).not.toHaveBeenCalled();
  expect(composer.attachmentFilesOf(view)?.get(composer.attachmentsOf(view.state)[0]?.id ?? "")?.text).toBeNull();
});

test("an attached text file is read into the tray's file", async () => {
  const { view, run } = box({ attachments: true });
  run(composer.addAttachments([file("notes.txt")]));
  const [a] = composer.attachmentsOf(view.state);
  expect(a?.pasted).toBe(false);
  await vi.waitFor(() => expect(composer.attachmentFilesOf(view)?.get(a?.id ?? "")?.text).toBe("hello"));
});

test("tray effects in one transaction apply in order", async () => {
  // a transaction's tray effects apply in order: two attaches add both, attaching then removing leaves none
  const { view, run } = box({ attachments: true });
  expect(run(Command.sequence(composer.addAttachments([file("a.txt")]), composer.addAttachments([file("b.txt")])))).toBe(true);
  // With no upload, each is ready as it goes in.
  expect(statuses(view.state)).toEqual(["a.txt done", "b.txt done"]);
  const [a, b] = composer.attachmentsOf(view.state);
  expect(run(Command.sequence(composer.removeAttachment(a?.id ?? ""), composer.removeAttachment(b?.id ?? "")))).toBe(true);
  expect(composer.attachmentsOf(view.state)).toEqual([]);
  expect(composer.attachmentFilesOf(view)?.get(a?.id ?? "")).toBeNull();
});
