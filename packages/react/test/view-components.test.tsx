import { basicSetup } from "@editor-components/basic";
import { createState, markAttributes, nodeAttributes, toggleMark } from "@editor-components/core";
import { callout } from "@editor-components/extensions/callout";
import { checklist } from "@editor-components/extensions/checklist";
import { flatList } from "@editor-components/extensions/flat-list";
import { ProseMirror, ProseMirrorDoc } from "@handlewithcare/react-prosemirror";
import { act, cleanup, render } from "@testing-library/react";
import { type EditorState, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { Editor, ownedView, useEditorView, viewComponentsOf } from "../src";
import { useEditorDispatch } from "../src/utils";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

const extension = [basicSetup(), markAttributes.of({ strong: { class: "font-bold" } })];

test("a mark given to a word keeps its text and attributes", async () => {
  // bold over a word, with markAttributes: the word stays, in a strong carrying the class
  render(
    <Editor.Root extensions={extension} defaultContent="<p>Select a word</p>">
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 7))));
  await act(async () => void toggleMark("strong")(view.state, view.dispatch));
  expect(view.state.doc.textContent).toBe("Select a word");
  expect(view.dom.textContent).toBe("Select a word");
  expect(view.dom.querySelector("strong.font-bold")?.textContent).toBe("Select");
});

function Owned({ initial }: { initial: EditorState }) {
  const [state, setState] = useState(initial);
  return (
    <ProseMirror state={state} dispatchTransaction={useEditorDispatch(setState)} {...viewComponentsOf(state)}>
      <ProseMirrorDoc />
      <Probe />
    </ProseMirror>
  );
}

test("an owned view draws mark attributes as Editor.Root does", async () => {
  // a <ProseMirror> of the app's with ownedView() and viewComponentsOf: the marked word stays, with its class
  render(<Owned initial={createState([extension, ownedView()], { content: "<p><strong>Select</strong> a word</p>" })} />);
  await act(async () => {});
  expect(view.dom.textContent).toBe("Select a word");
  expect(view.dom.querySelector("strong.font-bold")?.textContent).toBe("Select");
});

test("a node's parts take their classes with no wrapper", async () => {
  // a look classes a callout's icon and body and a to-do's box and text: each part has its class, right in the node's own element
  const parts = nodeAttributes.of({
    callout: { class: "look-callout" },
    "callout-icon": { class: "look-icon" },
    "callout-body": { class: "look-body" },
    checklist_item: { class: "look-todo" },
    "checklist-box": { class: "look-box" },
    "checklist-text": { class: "look-text" },
    "list-marker": { class: "look-marker" },
    "list-content": { class: "look-content" },
  });
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  render(
    <Editor.Root
      extensions={[basicSetup(), callout(), checklist(), flatList(), parts]}
      defaultContent='<aside data-node="callout"><p>Note</p></aside><div data-node="checklist-item"><div data-slot="checklist-text">Todo</div></div><div data-list-kind="bullet"><p>Item</p></div>'
    >
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  const aside = view.dom.querySelector("aside.look-callout");
  expect(aside?.parentElement).toBe(view.dom);
  expect([...(aside?.children ?? [])].map((el) => el.className)).toEqual(["look-icon", "look-body"]);
  const todo = view.dom.querySelector(".look-todo");
  expect(todo?.parentElement).toBe(view.dom);
  expect(todo?.querySelector(":scope > .look-box")?.getAttribute("role")).toBe("checkbox");
  expect(todo?.querySelector(":scope > .look-text")?.textContent).toBe("Todo");
  const item = view.dom.querySelector(".look-content")?.parentElement;
  expect(item?.parentElement).toBe(view.dom);
  expect(item?.querySelector(":scope > .look-marker")?.getAttribute("data-slot")).toBe("list-marker");
  // typing in the body edits the callout, drawn by the same element
  await act(async () => void view.dispatch(view.state.tr.insertText("!", 6)));
  expect(view.dom.querySelector("aside.look-callout .look-body")?.textContent).toBe("Note!");
  // and React has nothing to say of the islands ProseMirror keeps (the box is uneditable)
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
});
