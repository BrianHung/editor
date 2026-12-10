import { autocompleteOf, type CompletionSource, defineAutocomplete } from "@editor-components/autocomplete";
import { type Extension, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test, vi } from "vitest";
import { type ComposerOptions, composerOf, defineComposer, isEmpty, isPending, type Message, openSlashMenu, send, setAttachments } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

const box = (options: ComposerOptions = {}, ...more: Extension[]) =>
  (current = setup(union(defineComposer(options), defineBasicExtension(), ...more), options.editing ? "<p>first draft</p>" : undefined));

/** Let a send's promise, and the plugin view hearing of it, settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const sender = () => vi.fn((_: Message): unknown => undefined);
const texts = (onSend: ReturnType<typeof sender>) => onSend.mock.calls.map(([message]) => message.text);

test("Enter sends the text and empties the box; Shift+Enter starts a line; Enter in an empty box does nothing", async () => {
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
  expect(isEmpty(view.state)).toBe(true);
  expect(view.state.doc.textContent).toBe("");
});

test("⌘Enter sends with either send key; with mod-enter, Enter starts a line", async () => {
  const onSend = sender();
  const { view, type, press } = box({ onSend, sendKey: "mod-enter" });
  type("one");
  press("Enter");
  type("two");
  expect(view.state.doc.childCount).toBe(2);
  expect(onSend).not.toHaveBeenCalled();
  press("Mod-Enter");
  await settle();
  expect(texts(onSend)).toEqual(["one\ntwo"]);
});

test("a send whose promise is unsettled is pending: nothing else sends until it lands", async () => {
  let land = () => {};
  const onSend = sender().mockImplementation(() => new Promise<void>((resolve) => (land = resolve)));
  const { view, type, press } = box({ onSend });
  type("first");
  press("Enter");
  await settle();
  expect(isPending(view.state)).toBe(true);
  // The box is free to type in, but the next message waits.
  type("second");
  expect(send()(view.state)).toBe(false);
  press("Enter");
  await settle();
  expect(onSend).toHaveBeenCalledTimes(1);
  expect(view.state.doc.textContent).toBe("second");
  land();
  await settle();
  expect(isPending(view.state)).toBe(false);
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual(["first", "second"]);
});

test("a send that fails comes back into the box, unless something was typed since", async () => {
  const onSend = sender().mockImplementation(() => Promise.reject(new Error("offline")));
  const { view, type, press } = box({ onSend });
  type("lost");
  press("Enter");
  expect(view.state.doc.textContent).toBe("");
  await settle();
  expect(view.state.doc.textContent).toBe("lost");
  expect(isPending(view.state)).toBe(false);

  let fail = () => {};
  onSend.mockImplementation(() => new Promise((_, reject) => (fail = () => reject(new Error("offline")))));
  press("Enter");
  type("newer");
  fail();
  await settle();
  expect(view.state.doc.textContent).toBe("newer");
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

test("files attached are something to send with no text", async () => {
  const onSend = sender();
  const { view, run, press } = box({ onSend });
  expect(isEmpty(view.state)).toBe(true);
  run(setAttachments(2));
  expect(composerOf(view.state)?.attachments).toBe(2);
  expect(isEmpty(view.state)).toBe(false);
  press("Enter");
  await settle();
  expect(texts(onSend)).toEqual([""]);
});

test("a menu takes Enter first: it picks, and nothing is sent", async () => {
  const onSend = sender();
  const people: CompletionSource = (ctx) => {
    const at = ctx.trigger("@");
    return at && { from: at.from, queryFrom: at.queryFrom, options: [{ label: "Ada", apply: "Ada " }] };
  };
  const { view, type, press } = box({ onSend }, defineAutocomplete({ sources: [people] }));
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

test("openSlashMenu types the trigger, after a space past a word, and opens its list", async () => {
  const slash: CompletionSource = (ctx) => {
    const at = ctx.trigger("/");
    return at && { from: at.from, queryFrom: at.queryFrom, options: [{ label: "Code" }] };
  };
  const { view, type, run } = box({}, defineAutocomplete({ sources: [slash] }));
  type("see");
  run(openSlashMenu());
  await settle();
  expect(view.state.doc.textContent).toBe("see /");
  expect(autocompleteOf(view.state)?.options.map((o) => o.completion.label)).toEqual(["Code"]);
});
