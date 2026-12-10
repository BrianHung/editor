import { defineBasicExtension } from "@editor-components/extensions/basic";
import { useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import type { Message } from "../src";
import { Composer, ComposerLabels, defaultComposerLabels, useComposer } from "../src/react";

// jsdom measures no text; ProseMirror asks when it scrolls the selection into view.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

afterEach(cleanup);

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

function Box(props: Partial<Composer.RootProps>) {
  return (
    <Composer.Root extension={extension} placeholder="Message" {...props}>
      <Probe />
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

test("files attached make a message with no text; disabled, nothing sends", async () => {
  const { rerender } = render(<Box attachments={1} />);
  expect(root()?.dataset.empty).toBeUndefined();
  expect(state().canSend).toBe(true);
  rerender(<Box attachments={1} disabled />);
  expect(root()?.dataset.disabled).toBe("true");
  expect(state().canSend).toBe(false);
});

test("useComposer throws outside a Composer.Root", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(<State />)).toThrow(/Composer\.Root/);
});
