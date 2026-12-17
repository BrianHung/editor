import { createState, type EditorMode, type Extension, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { doc } from "@editor-components/extensions/doc";
import { history } from "@editor-components/extensions/history";
import { paragraph } from "@editor-components/extensions/paragraph";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorState, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Schema } from "prosemirror-model";
import { Profiler, useLayoutEffect, useRef, useState } from "react";
import { Selection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { addAttachments, continueListOnSend, composer, type SentMessage, sendMessage, sendRule } from "../src";
import { attachText } from "../src/commands";
import { Composer, ComposerLabels, useComposer } from "../src/react";

// jsdom measures no text; ProseMirror asks when it scrolls the selection into view.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
  // Nor `Blob.text`, which a text file is read with.
  Blob.prototype.text ??= function (this: Blob) {
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(this);
    });
  };
});

const extension = basicSetup();

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** A part of the app's own: what the hook says, as text. */
function State() {
  const { isEmpty, isMultiline, isPending, canSend } = useComposer();
  return <output aria-label="state">{JSON.stringify({ isEmpty, isMultiline, isPending, canSend })}</output>;
}

const state = () => JSON.parse(screen.getByLabelText("state").textContent ?? "{}");

interface BoxProps extends Partial<Composer.RootProps> {
  /** The tray: on with `upload` too. */
  attachments?: boolean;
  /** More of the editor's extension: a handler, a key behaviour. */
  more?: Extension;
  defaultContent?: string;
  mode?: EditorMode;
  /** `Composer.Content`'s. */
  autoFocus?: Composer.ContentProps["autoFocus"];
}

/** A box in an `Editor.Root` of its own, as an app's common case. */
function Box({ children, attachments, defaultContent, mode, more, autoFocus, ...props }: BoxProps) {
  const [made] = useState(() => union(composer({ attachments: attachments ?? !!props.upload }), extension, more ?? union()));
  return (
    <Editor.Root extension={made} defaultContent={defaultContent} mode={mode}>
      <Parts placeholder="Message" autoFocus={autoFocus} {...props}>
        {children}
      </Parts>
    </Editor.Root>
  );
}

/** The box's parts, under any editor with `composer()`. */
function Parts({ children, autoFocus, ...props }: Partial<Composer.RootProps> & Pick<Composer.ContentProps, "autoFocus">) {
  return (
    <Composer.Root {...props}>
      {children}
      <Probe />
      <Composer.Attachments />
      <Composer.Content autoFocus={autoFocus} />
      <Composer.Footer>
        <Composer.Start>
          <State />
        </Composer.Start>
        <Composer.End>
          <Composer.Cancel />
          <Composer.Send />
        </Composer.End>
      </Composer.Footer>
    </Composer.Root>
  );
}

/** Let the box's props reach its state, which they do once React has committed. */
const commit = () => act(async () => {});

const root = () => document.querySelector<HTMLElement>("[data-slot=composer]");
const type = (text: string) => act(() => view.dispatch(view.state.tr.insertText(text)));
/** Let a send's promise, and what hears of it, settle. */
const settle = () => act(() => vi.runAllTimersAsync());

test("the box exposes empty and multiline state", async () => {
  // the box's state is on it: empty, multiline once the text has two lines, and until it is emptied
  render(<Box />);
  await commit();
  expect(screen.getByRole("textbox", { name: "Message" })).toBeTruthy();
  expect(root()?.dataset.empty).toBe("");
  expect(state()).toEqual({ isEmpty: true, isMultiline: false, isPending: false, canSend: false });
  expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(true);

  type("one");
  expect(root()?.dataset.empty).toBeUndefined();
  expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false);
  act(() => {
    view.dispatch(view.state.tr.split(view.state.selection.from));
  });
  type("two");
  expect(root()?.dataset.multiline).toBe("");
  // Back to one line, it stays multiline: a layout that gave it more room shouldn't flip back.
  act(() => view.dispatch(view.state.tr.delete(4, view.state.doc.content.size)));
  expect(root()?.dataset.multiline).toBe("");
  act(() => view.dispatch(view.state.tr.delete(0, view.state.doc.content.size)));
  expect(root()?.dataset.multiline).toBeUndefined();
});

test("a non-paragraph block is multiline on one line", async () => {
  // a block other than a paragraph, such as code, is multiline on one line: it takes the box's own row
  render(<Box />);
  await commit();
  const code = view.state.schema.nodes.code_block!;
  act(() => view.dispatch(view.state.tr.setBlockType(0, view.state.doc.content.size, code)));
  expect(root()?.dataset.multiline).toBe("");
  type("const a = 1");
  expect(root()?.dataset.multiline).toBe("");
});

test("Send sends and empties; a promise holds it pending", async () => {
  // Send sends and empties the box; a promise holds it pending, send off, until it lands
  let land = () => {};
  const onSend = vi.fn((_: SentMessage) => new Promise<void>((resolve) => (land = resolve)));
  render(<Box onSend={onSend} />);
  type("hi");
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await settle();
  expect(onSend.mock.calls[0]?.[0].text).toBe("hi");
  expect(root()?.dataset.pending).toBe("");
  type("next");
  expect(state().isPending).toBe(true);
  expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(true);
  land();
  await settle();
  expect(root()?.dataset.pending).toBeUndefined();
  expect(state().canSend).toBe(true);
});

test("a refused Send stays enabled and calls onRefused", async () => {
  // a refused message: Send stays enabled with data-refused, and pressing it calls onRefused, never while the box only asks
  const onSend = vi.fn();
  const onRefused = vi.fn();
  const tooLong = sendRule.of((state) => (state.doc.textContent.length > 5 ? "Too long" : null));
  render(<Box onSend={onSend} onRefused={onRefused} more={tooLong} />);
  await commit();
  type("far too long");
  await commit();
  const button = screen.getByRole("button", { name: "Send" });
  expect(state().canSend).toBe(false);
  expect(button.hasAttribute("disabled")).toBe(false);
  expect(button.dataset.refused).toBe("");
  expect(root()?.dataset.refused).toBe("");
  // Drawing the box asked whether it can send, many times: nothing was said.
  expect(onRefused).not.toHaveBeenCalled();
  fireEvent.click(button);
  await settle();
  expect(onRefused).toHaveBeenCalledTimes(1);
  expect(onRefused).toHaveBeenCalledWith("Too long");
  expect(onSend).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(view.dom);
});

test("Send runs sendMessage, honouring its handlers", async () => {
  // Send runs sendMessage, as the key does: a handler that holds a message back holds it from the button too
  const onSend = vi.fn();
  // A length limit, as an app adds one: over it, the send key and the button both keep the text.
  const overLimit = vi.fn((state: import("prosemirror-state").EditorState, dispatch?: unknown) => !!dispatch && state.doc.textContent.length > 5);
  render(<Box onSend={onSend} more={sendMessage.handler(overLimit)} />);
  type("far too long");
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await settle();
  expect(overLimit).toHaveBeenCalled();
  expect(onSend).not.toHaveBeenCalled();
  expect(view.state.doc.textContent).toBe("far too long");
  act(() => view.dispatch(view.state.tr.delete(4, view.state.doc.content.size)));
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await settle();
  expect(onSend.mock.calls[0]?.[0].text).toBe("far");
});

/** A send button of the app's own, which notes what `send()` said. */
function SendNow({ said }: { said: boolean[] }) {
  const composer = useComposer();
  return (
    <button type="button" onClick={() => said.push(composer.send())}>
      Now
    </button>
  );
}

test("useComposer().send() says whether the message went", async () => {
  const sent: boolean[] = [];
  render(
    <Box>
      <SendNow said={sent} />
    </Box>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Now" }));
  type("hi");
  fireEvent.click(screen.getByRole("button", { name: "Now" }));
  await settle();
  expect(sent).toEqual([false, true]);
});

test("with continueListOnSend, Enter adds an item, Send sends", async () => {
  // in a list with continueListOnSend, Enter starts an item and the Send button sends
  const onSend = vi.fn();
  render(<Box onSend={onSend} more={continueListOnSend()} defaultContent="<ul><li><p>one</p></li></ul>" />);
  act(() => view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc))));
  fireEvent.keyDown(view.dom, { key: "Enter" });
  await settle();
  expect(onSend).not.toHaveBeenCalled();
  expect(view.state.doc.child(0).childCount).toBe(2);
  type("two");
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await settle();
  expect(onSend.mock.calls[0]?.[0].text).toBe("one\ntwo");
});

test("autoFocus puts the caret at the end or start", async () => {
  render(<Box autoFocus defaultContent="<p>typo</p>" />);
  await commit();
  expect(document.activeElement).toBe(view.dom);
  expect(view.state.selection.from).toBe(Selection.atEnd(view.state.doc).from);
  cleanup();
  render(<Box autoFocus="start" defaultContent="<p>typo</p>" />);
  await commit();
  expect(document.activeElement).toBe(view.dom);
  expect(view.state.selection.from).toBe(Selection.atStart(view.state.doc).from);
});

const replying = union(composer(), extension);

/** A host's part that shows the text only once Reply is pressed, after the box has mounted. */
function Reply() {
  const [shown, setShown] = useState(false);
  return (
    <Editor.Root extension={replying}>
      <Composer.Root placeholder="Message">
        <Probe />
        <button type="button" onClick={() => setShown(true)}>
          Reply
        </button>
        {shown ? <Composer.Content autoFocus /> : null}
      </Composer.Root>
    </Editor.Root>
  );
}

test("Content's autoFocus focuses the text once it mounts", async () => {
  // Content's autoFocus focuses the text when it mounts, after the box: a host's part that shows the text later
  render(<Reply />);
  await commit();
  fireEvent.click(screen.getByRole("button", { name: "Reply" }));
  await commit();
  expect(document.activeElement).toBe(view.dom);
});

test("autoFocus retries while the text can't take focus", async () => {
  // autoFocus tries again on later frames while the text can't take focus yet (a popover still opening)
  const focus = HTMLElement.prototype.focus;
  let refused = 0;
  // The first three tries find the text not yet focusable, as in a popover laid out hidden first.
  const spy = vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (this: HTMLElement, options?: FocusOptions) {
    if (this.dataset.slot === "editor-content" && refused < 3) {
      refused++;
      return;
    }
    focus.call(this, options);
  });
  // Frames only, as focus is tried a frame at a time: a second `useFakeTimers` would keep the first's.
  vi.useRealTimers();
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  try {
    render(<Box autoFocus />);
    await commit();
    expect(document.activeElement).not.toBe(view.dom);
    act(() => vi.advanceTimersToNextFrame());
    act(() => vi.advanceTimersToNextFrame());
    expect(document.activeElement).not.toBe(view.dom);
    act(() => vi.advanceTimersToNextFrame());
    expect(refused).toBe(3);
    expect(document.activeElement).toBe(view.dom);
  } finally {
    vi.useRealTimers();
    spy.mockRestore();
  }
});

test("editing starts with the message; Save and Cancel end it", async () => {
  const onSend = vi.fn();
  const onCancel = vi.fn();
  render(<Box editing defaultContent="<p>typo</p>" onSend={onSend} onCancel={onCancel} />);
  await commit();
  expect(root()?.dataset.editing).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await settle();
  expect(onSend.mock.calls[0]?.[0].text).toBe("typo");
  expect(view.state.doc.textContent).toBe("typo");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await settle();
  expect(onCancel).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(view.dom, { key: "Escape" });
  await settle();
  expect(onCancel).toHaveBeenCalledTimes(2);
});

test("Expand sets data-expanded until the box is emptied", async () => {
  // Expand gives the box more room: pressed, data-expanded on the box; emptied, it goes back
  render(
    <Box>
      <Composer.Expand />
    </Box>,
  );
  await commit();
  const expand = screen.getByRole("button", { name: "Expand" });
  expect(expand.getAttribute("aria-pressed")).toBe("false");
  // An empty box can be expanded too: it goes back on being emptied, not on being empty.
  act(() => expand.click());
  expect(root()?.dataset.expanded).toBe("");
  type("one");
  expect(root()?.dataset.expanded).toBe("");
  expect(screen.getByRole("button", { name: "Expand" }).getAttribute("aria-pressed")).toBe("true");
  act(() => expand.click());
  expect(root()?.dataset.expanded).toBeUndefined();
  act(() => expand.click());
  act(() => view.dispatch(view.state.tr.delete(0, view.state.doc.content.size)));
  expect(root()?.dataset.expanded).toBeUndefined();
});

test("streaming draws Stop and blocks sends", async () => {
  // streaming: Stop is drawn, and stops the reply; nothing sends meanwhile; data-streaming on the box
  const onStop = vi.fn();
  const onSend = vi.fn();
  const { rerender } = render(
    <Box onStop={onStop} onSend={onSend}>
      <Composer.Stop />
    </Box>,
  );
  await commit();
  expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  rerender(
    <Box onStop={onStop} onSend={onSend} streaming>
      <Composer.Stop />
    </Box>,
  );
  await commit();
  expect(root()?.dataset.streaming).toBe("");
  type("next");
  expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  await settle();
  expect(onStop).toHaveBeenCalledTimes(1);
  expect(onSend).not.toHaveBeenCalled();
});

test("Cancel is drawn only while editing", () => {
  render(
    <ComposerLabels.Provider value={{ send: "Envoyer" }}>
      <Box />
    </ComposerLabels.Provider>,
  );
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  expect(screen.getByRole("button", { name: "Envoyer" })).toBeTruthy();
});

/** A part of the app's own: a picker's files into the tray. */
function Picker({ files }: { files: File[] }) {
  const { addFiles } = useComposer();
  return (
    <button type="button" onClick={() => addFiles(files)}>
      Attach
    </button>
  );
}

const file = (name: string, type = "text/plain") => new File(["hello"], name, { type });

test("the tray lists files with name, size, progress, remove", async () => {
  // the tray is a list of the files, each named, with its size, progress and a remove button
  const onSend = vi.fn();
  let land = (_: string) => {};
  const upload = vi.fn(() => new Promise<{ src: string }>((resolve) => (land = (src) => resolve({ src }))));
  render(
    <Box upload={upload} onSend={onSend}>
      <Picker files={[file("notes.txt"), file("cat.png", "image/png")]} />
    </Box>,
  );
  expect(screen.queryByRole("list")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Attach" }));
  const tray = screen.getByRole("list", { name: "Attachments" });
  expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("aria-label"))).toEqual(["notes.txt", "cat.png"]);
  expect(tray.querySelector("img")?.getAttribute("src")).toBe("blob:preview");
  expect(screen.getAllByText("5 B")).toHaveLength(2);
  expect(screen.getByRole("progressbar", { name: "Uploading notes.txt" })).toBeTruthy();
  expect(root()?.dataset.attachments).toBe("2");
  // Something to send, but not until the files are in.
  expect(state()).toMatchObject({ isEmpty: false, canSend: false });
  await settle();
  await act(async () => land("https://files/cat"));
  fireEvent.click(screen.getByRole("button", { name: "Remove notes.txt" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(state().canSend).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await settle();
  expect(onSend.mock.calls[0]?.[0].attachments.map((a: { src: string }) => a.src)).toEqual(["https://files/cat"]);
  expect(screen.queryByRole("list")).toBeNull();
});

test("a pasted text chip shows its first line and line count", async () => {
  // pasted text's chip: named by its first line, its lines counted, and Edit puts it back as text
  render(<Box attachments />);
  act(() => void attachText("Line 0 of a log\nline 1\nline 2")(view.state, view.dispatch, view));
  const chip = screen.getByRole("listitem", { name: "Line 0 of a log" });
  expect(chip.dataset.pasted).toBe("");
  expect(chip.textContent).toContain("3 lines");
  fireEvent.click(screen.getByRole("button", { name: "Edit Line 0 of a log" }));
  expect(screen.queryByRole("list")).toBeNull();
  expect(view.state.doc.textBetween(0, view.state.doc.content.size, "\n")).toBe("Line 0 of a log\nline 1\nline 2");
});

test("a one-line paste chip shows its first 100 characters", () => {
  render(<Box attachments />);
  act(() => void attachText(` ${"x".repeat(5000)}`)(view.state, view.dispatch, view));
  expect(screen.getByRole("listitem").getAttribute("aria-label")).toBe("x".repeat(100));
});

test("a file chip has no Edit; a text file's lines show later", async () => {
  vi.useRealTimers();
  render(<Box attachments />);
  act(() => void addAttachments([new File(["one line"], "notes.txt", { type: "text/plain" })])(view.state, view.dispatch));
  const chip = screen.getByRole("listitem", { name: "notes.txt" });
  expect(chip.dataset.pasted).toBeUndefined();
  expect(screen.queryByRole("button", { name: /^Edit/ })).toBeNull();
  await vi.waitFor(() => expect(chip.textContent).toContain("1 line"));
});

/** Counts the editor's states it is drawn with: one more for each commit of the editor. */
let editorRenders = 0;
function EditorRenders() {
  useEditorState((state) => state);
  editorRenders++;
  return null;
}

test("upload progress redraws its bar, not the editor", async () => {
  // an upload's progress redraws its bar, not the editor: no transaction, no commit, no render of the text
  let report = (_: number) => {};
  const upload = vi.fn(
    (_: File, { onProgress }: { onProgress: (p: { loaded: number; total: number }) => void }) =>
      new Promise<{ src: string }>(() => (report = (loaded) => onProgress({ loaded, total: 100 }))),
  );
  let content = 0;
  let bar = 0;
  render(
    <Editor.Root extension={union(composer({ attachments: true }), extension)}>
      <Composer.Root placeholder="Message" upload={upload}>
        <Probe />
        <EditorRenders />
        <Profiler id="tray" onRender={() => bar++}>
          <Composer.Attachments />
        </Profiler>
        <Profiler id="content" onRender={() => content++}>
          <Composer.Content />
        </Profiler>
        <Picker files={[file("notes.txt")]} />
      </Composer.Root>
    </Editor.Root>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Attach" }));
  await settle();
  const [state, renders, contents, bars] = [view.state, editorRenders, content, bar];
  for (const loaded of [10, 40, 70]) await act(async () => report(loaded));
  expect(screen.getByRole("progressbar", { name: "Uploading notes.txt" }).getAttribute("value")).toBe("0.7");
  // Three ticks: the bar drew each, and the editor none.
  expect(bar - bars).toBe(3);
  expect(view.state).toBe(state);
  expect(editorRenders - renders).toBe(0);
  expect(content - contents).toBe(0);
});

test("a failed upload says so, and Retry uploads it again", async () => {
  let fail = () => {};
  const upload = vi.fn(() => new Promise<{ src: string }>((_, reject) => (fail = () => reject(new Error("offline")))));
  render(
    <Box upload={upload}>
      <Picker files={[file("notes.txt")]} />
    </Box>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Attach" }));
  await settle();
  await act(async () => fail());
  expect(screen.getByRole("alert").textContent).toBe("Upload failed");
  expect(screen.getByRole("listitem").dataset.status).toBe("failed");
  fireEvent.click(screen.getByRole("button", { name: "Retry notes.txt" }));
  await settle();
  expect(upload).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("listitem").dataset.status).toBe("uploading");
});

test("← from text start enters the tray; Backspace removes", async () => {
  // from the start of the text, ← goes into the tray; Backspace removes the file there, → goes back
  render(
    <Box attachments>
      <Picker files={[file("a.txt"), file("b.txt"), file("c.txt")]} />
    </Box>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Attach" }));
  await settle();
  type("hi");
  // Past the start, ← is the text's.
  act(() => view.focus());
  fireEvent.keyDown(view.dom, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(view.dom);
  act(() => view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc))));
  fireEvent.keyDown(view.dom, { key: "ArrowLeft" });
  await settle();
  const items = () => screen.queryAllByRole("listitem");
  expect(document.activeElement).toBe(items()[2]);
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(items()[1]);
  act(() => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Backspace" });
  });
  expect(items().map((item) => item.getAttribute("aria-label"))).toEqual(["a.txt", "c.txt"]);
  // The one before takes focus.
  expect(document.activeElement).toBe(items()[0]);
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "End" });
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "ArrowRight" });
  expect(document.activeElement).toBe(view.dom);
  expect(view.state.selection.from).toBe(Selection.atStart(view.state.doc).from);
});

test("a read-only mode disables the box and sending", () => {
  render(<Box mode="view" defaultContent="<p>hi</p>" />);
  expect(root()?.dataset.disabled).toBe("");
  expect(state().canSend).toBe(false);
});

/** Whether the box takes files, as the hook says. */
function TakesFiles() {
  const { canAttach } = useComposer();
  return <output aria-label="Takes files">{String(canAttach)}</output>;
}

test("useComposer().canAttach reflects attachments", () => {
  render(
    <Box attachments>
      <TakesFiles />
    </Box>,
  );
  expect(screen.getByRole("status", { name: "Takes files" }).textContent).toBe("true");
  cleanup();
  render(
    <Box>
      <TakesFiles />
    </Box>,
  );
  expect(screen.getByRole("status", { name: "Takes files" }).textContent).toBe("false");
});

test("Composer.Root and useComposer need composer in the editor", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() =>
    render(
      <Editor.Root extension={extension}>
        <State />
      </Editor.Root>,
    ),
  ).toThrow(/put composer\(\) in the editor/);
  expect(() =>
    render(
      <Editor.Root extension={extension}>
        <Composer.Root />
      </Editor.Root>,
    ),
  ).toThrow(/put composer\(\) in the editor/);
});

/** A send button of the page's own, outside the box. */
function Outside() {
  const { canSend, send } = useComposer();
  return (
    <button type="button" disabled={!canSend} onClick={send}>
      Post
    </button>
  );
}

test("useComposer works anywhere in the editor", async () => {
  // useComposer works anywhere in the editor, outside the box: a send button of the page's own
  const onSend = vi.fn();
  render(
    <Editor.Root extension={union(composer(), extension)}>
      <Probe />
      <Outside />
      <Parts onSend={onSend} />
    </Editor.Root>,
  );
  type("from outside");
  fireEvent.click(screen.getByRole("button", { name: "Post" }));
  await settle();
  expect(onSend.mock.calls[0]?.[0].text).toBe("from outside");
});

test("props are live without a new editor", async () => {
  // the props are live: a new onSend, placeholder or editing reaches the box without a new editor
  const first = vi.fn();
  const second = vi.fn();
  const { rerender } = render(<Box onSend={first} placeholder="Message" />);
  await commit();
  const mounted = view;
  rerender(<Box onSend={second} placeholder="Reply" editing />);
  await commit();
  expect(view).toBe(mounted);
  expect(screen.getByRole("textbox", { name: "Reply" })).toBeTruthy();
  expect(view.dom.querySelector("[data-placeholder]")?.getAttribute("data-placeholder")).toBe("Reply");
  expect(root()?.dataset.editing).toBe("");
  type("hi");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await settle();
  expect(first).not.toHaveBeenCalled();
  expect(second.mock.calls[0]?.[0].text).toBe("hi");
});

test("the box takes an app's schema with the message's nodes", async () => {
  // a schema of the app's own: the box takes any schema with the message's nodes, through Editor.Root's schema
  const onSend = vi.fn();
  // A schema made apart from the extension, as a CRDT binding's is: it has more than the box needs.
  const schema = new Schema({
    nodes: {
      doc: { content: "block+" },
      paragraph: { group: "block", content: "inline*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
      heading: { group: "block", content: "inline*", attrs: { level: { default: 1 } }, toDOM: (n) => [`h${n.attrs.level}`, 0] },
      text: { group: "inline" },
    },
    marks: {},
  });
  render(
    <Editor.Root extension={union(composer(), doc(), paragraph(), history())} schema={schema}>
      <Probe />
      <Parts onSend={onSend} />
    </Editor.Root>,
  );
  await commit();
  expect(view.state.schema).toBe(schema);
  type("in my schema");
  fireEvent.keyDown(view.dom, { key: "Enter" });
  await settle();
  expect(onSend.mock.calls[0]?.[0].doc.type.schema).toBe(schema);
  expect(onSend.mock.calls[0]?.[0].text).toBe("in my schema");
});

/** A view the app makes and owns, its state in React: the box's parts serve it through Editor.Provider. */
function OwnedBox({ onSend, editing }: { onSend: (message: SentMessage) => void; editing?: boolean }) {
  const [initial] = useState(() => createState(union(composer({ attachments: true }), extension), { content: "<p></p>" }));
  const [current, setCurrent] = useState(initial);
  const [owned, setOwned] = useState<EditorView | null>(null);
  const mount = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const made: EditorView = new EditorView(mount.current, {
      state: initial,
      dispatchTransaction(tr) {
        dispatchTransaction.call(made, tr);
        setCurrent(made.state);
      },
    });
    view = made;
    setOwned(made);
    return () => made.destroy();
  }, [initial]);
  return (
    <Editor.Provider view={owned} state={current}>
      <Composer.Root onSend={onSend} editing={editing} placeholder="Describe the issue">
        <Composer.Attachments />
        <div ref={mount} />
        <Composer.Footer>
          <Composer.Start>
            <State />
          </Composer.Start>
          <Composer.End>
            <Composer.Cancel />
            <Composer.Send />
          </Composer.End>
        </Composer.Footer>
      </Composer.Root>
    </Editor.Provider>
  );
}

test("under Editor.Provider the box serves an app-owned view", async () => {
  // under Editor.Provider, the box serves a view the app owns: its placeholder, keys, Send, editing and tray
  const onSend = vi.fn();
  const { rerender } = render(<OwnedBox onSend={onSend} />);
  await commit();
  expect(view.dom.getAttribute("aria-placeholder")).toBe("Describe the issue");
  expect(root()?.dataset.empty).toBe("");
  type("a bug");
  expect(state().canSend).toBe(true);
  fireEvent.keyDown(view.dom, { key: "Enter" });
  await settle();
  expect(onSend.mock.calls[0]?.[0].text).toBe("a bug");
  expect(view.state.doc.textContent).toBe("");
  // Editing, live: Save keeps the text, and the tray takes a picker's files.
  rerender(<OwnedBox onSend={onSend} editing />);
  await commit();
  type("fixed");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await settle();
  expect(onSend.mock.calls[1]?.[0].text).toBe("fixed");
  expect(view.state.doc.textContent).toBe("fixed");
  act(() => {
    addAttachments([file("log.txt")])(view.state, view.dispatch);
  });
  await settle();
  expect(screen.getByRole("listitem").getAttribute("aria-label")).toBe("log.txt");
  // ← from the start of the text goes into the tray: no extension added under the Provider.
  act(() => view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc))));
  fireEvent.keyDown(view.dom, { key: "ArrowLeft" });
  await settle();
  expect(document.activeElement).toBe(screen.getByRole("listitem"));
});
