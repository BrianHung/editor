// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { createState, type EditorMode, mode } from "@editor-components/core";
import { ownedView, useEditorView, viewComponentsOf } from "@editor-components/react";
import { useEditorDispatch } from "@editor-components/react/utils";
import { ProseMirror, ProseMirrorDoc } from "@handlewithcare/react-prosemirror";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { suggestions } from "../src";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** An editor whose state the app keeps, as an app keeps a field with its others. */
function Owned({ initial, kept }: { initial: EditorState; kept: (state: EditorState) => void }) {
  const [state, setState] = useState(initial);
  const dispatchTransaction = useEditorDispatch((next) => {
    kept(next);
    setState(next);
  });
  return (
    <ProseMirror state={state} dispatchTransaction={dispatchTransaction} {...viewComponentsOf(state)}>
      <ProseMirrorDoc />
      <Probe />
    </ProseMirror>
  );
}

const typed: Record<EditorMode, string> = {
  edit: 'doc(paragraph("hello!"))',
  suggest: 'doc(paragraph("hello", insertion("!")))',
  comment: 'doc(paragraph("hello"))',
  view: 'doc(paragraph("hello"))',
};

test.each(Object.entries(typed) as [EditorMode, string][])("an owned view applies typing as Editor.Root does, in %s mode", async (editorMode, doc) => {
  // the app's own <ProseMirror> with useEditorDispatch: the mode records or refuses the edit, as under Editor.Root
  const made = createState([basicSetup(), suggestions({ generateId: () => "s" }), mode({ mode: editorMode }), ownedView()], { content: "<p>hello</p>" });
  const states: EditorState[] = [];
  render(<Owned initial={made} kept={(state) => states.push(state)} />);
  await act(async () => {});
  await act(async () => void view.dispatch(view.state.tr.insertText("!", 6)));
  expect(view.state.doc.toString().replace(/\(\{[^}]*\}\)/g, "")).toBe(doc);
  // What the app kept is what the view shows; a refused edit keeps nothing.
  expect(states.at(-1) ?? null).toBe(editorMode === "edit" || editorMode === "suggest" ? view.state : null);
});
