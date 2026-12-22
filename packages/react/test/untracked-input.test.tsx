import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { blockquote } from "@editor-components/extensions/blockquote";
import { doc } from "@editor-components/extensions/doc";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { Editor, useEditorView } from "../src";

afterEach(cleanup);

/** Lists and quotes, `> ` making a quote, as in Markdown. */
const markdownQuotes = union(doc(), paragraph(), list(), blockquote({ trigger: ">" }));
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
])("browser-written text (%s) reaches the state", async (char, after) => {
  // text the browser wrote itself (%s, as execCommand does) reaches the state, and the key after it neither throws nor loses it
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  render(
    <Editor.Root extension={markdownQuotes} defaultContent={docOf(markdownQuotes, ({ doc, p }) => doc(p("one"), p()))}>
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

async function mount(content: string) {
  render(
    <Editor.Root extension={basicSetup()} defaultContent={content}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  view.focus();
}

async function select(pos: number) {
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
  });
}

test("script text after a cancelled key reaches the state", async () => {
  // text a script writes right after a typed key reaches the state: the key's own beforeinput, cancelled, took no edit
  await mount("<p>one</p><p></p>");
  await select(6);
  // react-prosemirror takes a typed key from its beforeinput and cancels it; the script edits in the same task.
  await act(async () => {
    view.dom.dispatchEvent(new InputEvent("beforeinput", { inputType: "formatBold", bubbles: true, cancelable: true }));
    execInsertText(view.dom.querySelectorAll("p")[1] as HTMLElement, "x");
  });
  expect(view.state.doc.lastChild?.textContent).toBe("x");
});

test("an earlier React batch isn't read as a browser edit", async () => {
  // a batch React drew in an earlier task is not read, nor undone, as the browser's edit
  await mount("<p>one</p><p></p>");
  await select(6);
  const paragraph = view.dom.querySelectorAll("p")[1] as HTMLElement;
  // What a widget React mounts after its commit does: a node added under the text, handed to the observer in its own task.
  const widget = document.createElement("span");
  widget.contentEditable = "false";
  await act(async () => {
    paragraph.prepend(widget);
    await Promise.resolve();
  });
  // A task later, before any timer has run.
  const start = Date.now();
  while (Date.now() <= start + 1);
  await act(async () => {
    widget.after(document.createTextNode("x"));
    paragraph.querySelector("br")?.remove();
    document.getSelection()?.collapse(paragraph.lastChild, 1);
    view.dom.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: "x", bubbles: true }));
  });
  expect(view.state.doc.lastChild?.textContent).toBe("x");
  expect(widget.isConnected).toBe(true);
});

test("browser deletions keep the old selection out", async () => {
  // deletions the browser makes are read without writing the old selection into the changed text
  const errors: unknown[] = [];
  const onError = (event: ErrorEvent) => {
    errors.push(event.error);
    event.preventDefault();
  };
  window.addEventListener("error", onError);
  await mount("<blockquote><p>abcdef</p></blockquote>");
  await select(8);
  const text = () => view.dom.querySelector("p")?.firstChild as Text;
  // An edit that changes nothing: the read finds no change, and the blocks it looked at stay unredrawn.
  await act(async () => {
    text().data = "abcdef";
    view.dom.dispatchEvent(new InputEvent("input", { inputType: "insertReplacementText", bubbles: true }));
  });
  await select(8);
  // execCommand("delete") at the end: the last letter goes, the cursor before where it was.
  await act(async () => {
    text().data = "abcde";
    document.getSelection()?.collapse(text(), 5);
    view.dom.dispatchEvent(new InputEvent("input", { inputType: "deleteContentBackward", bubbles: true }));
  });
  window.removeEventListener("error", onError);
  expect(errors).toEqual([]);
  expect(view.state.doc.textContent).toBe("abcde");
});

test("a browser paragraph outside code is Enter in code", async () => {
  // a paragraph the browser starts outside a code block's text is Enter in the code: a new line
  await mount("<pre><code>ab</code></pre>");
  await select(3);
  const pre = view.dom.querySelector("pre") as HTMLElement;
  await act(async () => {
    // execCommand("insertParagraph") at the end of a `<pre><code>`, as Chrome does it: a second `<code>` after the first.
    const line = document.createElement("code");
    line.append(document.createElement("br"));
    pre.append(line);
    document.getSelection()?.collapse(line, 0);
    view.dom.dispatchEvent(new InputEvent("input", { inputType: "insertParagraph", bubbles: true }));
  });
  expect(view.state.doc.firstChild?.type.name).toBe("code_block");
  expect(view.state.doc.firstChild?.textContent).toBe("ab\n");
  expect(pre.querySelectorAll("code")).toHaveLength(1);
});
