import { basicSetup } from "@editor-components/basic";
import { createState, markAttributes, toggleMark, union } from "@editor-components/core";
import { ProseMirror, ProseMirrorDoc } from "@handlewithcare/react-prosemirror";
import { act, cleanup, render } from "@testing-library/react";
import { type EditorState, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { Editor, ownedView, useEditorDispatch, useEditorView, viewComponentsOf } from "../src";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

const extension = union(basicSetup(), markAttributes.of({ strong: { class: "font-bold" } }));

test("a mark the selection is given keeps its text, with the mark's view attributes", async () => {
  // bold over a word, with markAttributes: the word stays, in a strong carrying the class
  render(
    <Editor.Root extension={extension} defaultContent="<p>Select a word</p>">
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
  render(<Owned initial={createState(union(extension, ownedView()), { content: "<p><strong>Select</strong> a word</p>" })} />);
  await act(async () => {});
  expect(view.dom.textContent).toBe("Select a word");
  expect(view.dom.querySelector("strong.font-bold")?.textContent).toBe("Select");
});
