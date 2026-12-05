import { type Editor as EditorInstance, isMarkActive } from "@brianhung/editor-core";
import { defineBasicExtension } from "@brianhung/editor-extensions";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditor, useEditorInstance, useEditorState } from "../src";

afterEach(cleanup);

const extension = defineBasicExtension();
type Page = EditorInstance<NonNullable<typeof extension._typing>>;

/** A toolbar button as an app would write one: state in, command out. */
function BoldButton() {
  const editor = useEditorInstance<typeof extension>();
  const on = useEditorState((state) => isMarkActive(state, "strong"));
  return (
    <button type="button" aria-pressed={on} onClick={() => editor.commands.toggleBold()}>
      Bold
    </button>
  );
}

function App({ onEditor, onDocChange }: { onEditor: (e: Page) => void; onDocChange?: (text: string) => void }) {
  const editor = useEditor({ extension, defaultContent: "<p>hello world</p>" });
  onEditor(editor);
  return (
    <Editor.Root editor={editor} onDocChange={(doc) => onDocChange?.(doc.textContent)}>
      <BoldButton />
      <Editor.Content />
    </Editor.Root>
  );
}

test("Root and Content render the document, editable, and the editor knows its view", async () => {
  let editor: Page | undefined;
  render(<App onEditor={(e) => (editor = e)} />);
  await act(async () => {});
  const content = document.querySelector("[data-slot=editor-content]")!;
  expect(content.textContent).toBe("hello world");
  expect(content.getAttribute("contenteditable")).toBe("true");
  expect(editor!.view).not.toBe(null);
  expect(editor!.state.doc.textContent).toBe("hello world");
});

test("a button reads the state with useEditorState and runs a command; changes are reported", async () => {
  let editor: Page | undefined;
  const changes: string[] = [];
  render(<App onEditor={(e) => (editor = e)} onDocChange={(t) => changes.push(t)} />);
  await act(async () => {});
  const button = screen.getByRole("button", { name: "Bold" });
  expect(button.getAttribute("aria-pressed")).toBe("false");

  await act(async () => {
    const view = editor!.view!;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  await act(async () => {
    fireEvent.click(button);
  });
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(editor!.state.doc.toString()).toBe('doc(paragraph(strong("hello"), " world"))');
  // A mark is a change to the document; moving the selection was not.
  expect(changes).toEqual(["hello world"]);

  await act(async () => {
    editor!.view!.dispatch(editor!.state.tr.insertText("!", 12));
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
