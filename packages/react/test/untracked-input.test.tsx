import { defineBasicExtension } from "@editor-components/basic";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { Editor, useEditorView } from "../src";

afterEach(cleanup);
// jsdom measures no text; ProseMirror asks when it scrolls the selection into view.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** What `document.execCommand("insertText", false, text)` does in Chrome to an empty paragraph: no `beforeinput`, its `<br>` replaced by the text, then `input`. */
function execInsertText(paragraph: HTMLElement, text: string) {
  paragraph.replaceChildren(document.createTextNode(text));
  document.getSelection()?.collapse(paragraph.firstChild, text.length);
  view.dom.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: text, bubbles: true }));
}

/** A key typed as react-prosemirror takes it, from `beforeinput`: through `handleTextInput`, so input rules run. */
function type(text: string) {
  const { from, to } = view.state.selection;
  const typed = view.someProp("handleTextInput", (f) => f(view, from, to, text, () => view.state.tr.insertText(text, from, to)));
  if (!typed) view.dispatch(view.state.tr.insertText(text, from, to));
}

test.each([
  ["-", "bullet_list(list_item(paragraph))"],
  [">", "blockquote(paragraph)"],
  ["a", 'paragraph("a ")'],
])("text the browser wrote itself (%s, as execCommand does) reaches the state, and the key after it neither throws nor loses it", async (char, after) => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  render(
    <Editor.Root extension={defineBasicExtension({ quoteTrigger: ">" })} defaultContent="<p>one</p><p></p>">
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  view.focus();
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6)));
  });
  const paragraph = view.dom.querySelectorAll("p")[1] as HTMLElement;
  await act(async () => execInsertText(paragraph, char));
  expect(view.state.doc.lastChild?.textContent).toBe(char);
  await act(async () => type(" "));
  expect(view.state.doc.lastChild?.toString()).toBe(after);
  expect(view.dom.querySelectorAll("p")).toHaveLength(2);
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
});
