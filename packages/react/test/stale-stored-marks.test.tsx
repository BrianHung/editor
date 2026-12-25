import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { bold } from "@editor-components/extensions/bold";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "../src";

afterEach(cleanup);
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

test("⌘B on a caret survives a meta-only stale transaction", async () => {
  // ⌘B on a caret, then a plugin view's meta-only transaction from the state the view still shows, keeps bold stored
  render(
    <Editor.Root extensions={basicSetup()} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p("hello")))}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  });
  await act(async () => {
    const older = view.state;
    bold.toggle(older, view.dispatch);
    // Before React draws it: a plugin's own state, from the state the view shows.
    view.dispatch(older.tr.setMeta("upload progress", 0.5));
  });
  expect(view.state.storedMarks?.map((m) => m.type.name)).toEqual(["strong"]);
});
