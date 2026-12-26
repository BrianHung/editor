import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "../src";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

// A known bug in @handlewithcare/react-prosemirror 3.4.1: its commit marks a move the browser made
// as read before its selectionchange arrives, so the move never reaches the state. See
// docs/upstream/react-prosemirror-selection-commit.md. When a release fixes it, this fails: make
// it a plain test.
test.fails("a render before selectionchange keeps the caret move", async () => {
  // a render between a caret the browser moved and its selectionchange doesn't lose the move
  render(
    <Editor.Root extensions={basicSetup()} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p("hello")))}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  view.focus();
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)));
  });
  expect(view.state.selection.head).toBe(4);
  // The browser moves the caret, as an arrow key does: the DOM selection changes, and its
  // selectionchange event is a task of its own, still to come.
  const text = view.dom.querySelector("p")?.firstChild;
  if (!text) throw new Error("no text");
  document.getSelection()?.collapse(text, 1);
  // Before it, something else renders the editor: a transaction that leaves the selection alone.
  await act(async () => {
    view.dispatch(view.state.tr.setMeta("presence", "tick"));
  });
  await act(async () => {
    document.dispatchEvent(new Event("selectionchange"));
  });
  expect(view.state.selection.head).toBe(2);
});
