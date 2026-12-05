import { defineKeymap, isActive } from "@editor-components/core";
import { defineBasicExtension, toggleBold } from "@editor-components/extensions";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useCommand, useEditorState, useEditorView, useExtension } from "../src";

afterEach(cleanup);

const extension = defineBasicExtension();

/** A toolbar button as an app would write one: state in, command out. */
function BoldButton() {
  const on = useEditorState((state) => isActive(state, "strong"));
  const run = useCommand();
  return (
    <button type="button" aria-pressed={on} onClick={() => run(toggleBold())}>
      Bold
    </button>
  );
}

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

function App({ onDocChange }: { onDocChange?: (text: string) => void }) {
  return (
    <Editor.Root extension={extension} defaultContent="<p>hello world</p>" onDocChange={(doc) => onDocChange?.(doc.textContent)}>
      <Probe />
      <BoldButton />
      <Editor.Content />
    </Editor.Root>
  );
}

test("Root and Content render the document, editable, and hooks hand out ProseMirror's view", async () => {
  render(<App />);
  await act(async () => {});
  const content = document.querySelector("[data-slot=editor-content]")!;
  expect(content.textContent).toBe("hello world");
  expect(content.getAttribute("contenteditable")).toBe("true");
  expect(view.dom).toBe(content);
  expect(view.state.doc.textContent).toBe("hello world");
});

test("a button reads the state with useEditorState and runs a command with useCommand; changes are reported", async () => {
  const changes: string[] = [];
  render(<App onDocChange={(t) => changes.push(t)} />);
  await act(async () => {});
  const button = screen.getByRole("button", { name: "Bold" });
  expect(button.getAttribute("aria-pressed")).toBe("false");

  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  await act(async () => {
    fireEvent.click(button);
  });
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(view.state.doc.toString()).toBe('doc(paragraph(strong("hello"), " world"))');
  // A mark is a change to the document; moving the selection was not.
  expect(changes).toEqual(["hello world"]);

  await act(async () => {
    view.dispatch(view.state.tr.insertText("!", 12));
  });
  expect(changes).toEqual(["hello world", "hello world!"]);
  expect(document.querySelector("[data-slot=editor-content]")!.textContent).toBe("hello world!");
});

test("a part outside Root says where it belongs", () => {
  const spy = console.error;
  console.error = () => {};
  expect(() => render(<BoldButton />)).toThrow(/inside <Editor.Root>/);
  console.error = spy;
});

const f2Seen: string[] = [];
const f2 = defineKeymap({ F2: () => (f2Seen.push("F2"), true) });

function Menu() {
  useExtension(f2);
  return null;
}

function Host({ open }: { open: boolean }) {
  return (
    <Editor.Root extension={extension} defaultContent="<p>hi</p>">
      <Probe />
      {open && <Menu />}
      <Editor.Content />
    </Editor.Root>
  );
}

test("useExtension adds an extension while a component is mounted, and takes it away after", async () => {
  const press = () => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F2" })));
  const { rerender } = render(<Host open={true} />);
  await act(async () => {});
  expect(press()).toBe(true);
  rerender(<Host open={false} />);
  await act(async () => {});
  expect(press()).toBeFalsy();
  expect(f2Seen).toEqual(["F2"]);
  // Typing still works after the plugins changed under React.
  await act(async () => {
    view.dispatch(view.state.tr.insertText("!", 3));
  });
  expect(document.querySelector("[data-slot=editor-content]")!.textContent).toBe("hi!");
});
