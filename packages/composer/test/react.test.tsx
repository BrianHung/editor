import { defineBasicExtension } from "@editor-components/extensions/basic";
import { useEditorState, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Profiler } from "react";
import { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import type { Message } from "../src";
import { Composer, ComposerLabels, defaultComposerLabels, useComposer } from "../src/react";

// jsdom measures no text; ProseMirror asks when it scrolls the selection into view.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

afterEach(cleanup);
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

const extension = defineBasicExtension();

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

function Box({ children, ...props }: Partial<Composer.RootProps>) {
  return (
    <Composer.Root extension={extension} placeholder="Message" {...props}>
      {children}
      <Probe />
      <Composer.Attachments />
      <Composer.Content />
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

const root = () => document.querySelector<HTMLElement>("[data-slot=composer]");
const type = (text: string) => act(() => view.dispatch(view.state.tr.insertText(text)));
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve)));

test("the box's state is on it: empty, multiline once the text has two lines, and until it is emptied", async () => {
  render(<Box />);
  expect(screen.getByRole("textbox", { name: "Message" })).toBeTruthy();
  expect(root()?.dataset.empty).toBe("true");
  expect(state()).toEqual({ isEmpty: true, isMultiline: false, isPending: false, canSend: false });
  expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(true);

  type("one");
  expect(root()?.dataset.empty).toBeUndefined();
  expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false);
  act(() => {
    view.dispatch(view.state.tr.split(view.state.selection.from));
  });
  type("two");
  expect(root()?.dataset.multiline).toBe("true");
  // Back to one line, it stays multiline: a layout that gave it more room shouldn't flip back.
  act(() => view.dispatch(view.state.tr.delete(4, view.state.doc.content.size)));
  expect(root()?.dataset.multiline).toBe("true");
  act(() => view.dispatch(view.state.tr.delete(0, view.state.doc.content.size)));
  expect(root()?.dataset.multiline).toBeUndefined();
});

test("Send sends and empties the box; a promise holds it pending, send off, until it lands", async () => {
  let land = () => {};
  const onSend = vi.fn((_: Message) => new Promise<void>((resolve) => (land = resolve)));
  render(<Box onSend={onSend} />);
  type("hi");
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await settle();
  expect(onSend.mock.calls[0]?.[0].text).toBe("hi");
  expect(root()?.dataset.pending).toBe("true");
  type("next");
  expect(state().isPending).toBe(true);
  expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(true);
  land();
  await settle();
  expect(root()?.dataset.pending).toBeUndefined();
  expect(state().canSend).toBe(true);
});

test("editing: it starts with the message, Save keeps it, and Cancel or Escape leave", async () => {
  const onSend = vi.fn();
  const onCancel = vi.fn();
  render(<Box editing defaultContent="<p>typo</p>" onSend={onSend} onCancel={onCancel} />);
  expect(root()?.dataset.editing).toBe("true");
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

test("Cancel is drawn only while editing; labels come from ComposerLabels", () => {
  render(
    <ComposerLabels.Provider value={{ ...defaultComposerLabels, send: "Envoyer" }}>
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

test("the tray is a list of the files, each named, with its size, progress and a remove button", async () => {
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

/** Counts the editor's states it is drawn with: one more for each commit of the editor. */
let editorRenders = 0;
function EditorRenders() {
  useEditorState((state) => state);
  editorRenders++;
  return null;
}

test("an upload's progress redraws its bar, not the editor: no transaction, no commit, no render of the text", async () => {
  let report = (_: number) => {};
  const upload = vi.fn(
    (_: File, { onProgress }: { onProgress: (p: { loaded: number; total: number }) => void }) =>
      new Promise<{ src: string }>(() => (report = (loaded) => onProgress({ loaded, total: 100 }))),
  );
  let content = 0;
  let bar = 0;
  render(
    <Composer.Root extension={extension} placeholder="Message" upload={upload}>
      <Probe />
      <EditorRenders />
      <Profiler id="tray" onRender={() => bar++}>
        <Composer.Attachments />
      </Profiler>
      <Profiler id="content" onRender={() => content++}>
        <Composer.Content />
      </Profiler>
      <Picker files={[file("notes.txt")]} />
    </Composer.Root>,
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

test("from the start of the text, ← goes into the tray; Backspace removes the file there, → goes back", async () => {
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

test("disabled, nothing sends", () => {
  render(<Box disabled defaultContent="<p>hi</p>" />);
  expect(root()?.dataset.disabled).toBe("true");
  expect(state().canSend).toBe(false);
});

test("useComposer throws outside a Composer.Root", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(<State />)).toThrow(/Composer\.Root/);
});
