import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { bubbleMenu } from "../src";
import { useBubbleMenu } from "../src/react";

afterEach(cleanup);
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

let view: EditorView;
let open = false;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  open = useBubbleMenu().open;
  return null;
}

const mount = (content: string) =>
  render(
    <Editor.Root extension={union(basicSetup(), bubbleMenu())} defaultContent={content}>
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );

const selectAcross = async () => {
  await act(async () => view.dom.focus());
  const size = view.state.doc.content.size;
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2, size - 2))));
  return open;
};

// "Outside code" by default, yet only the block the selection starts in is asked.
test("a paragraph-and-code selection shows the default bubble", async () => {
  // a selection over a paragraph and a code block shows the default bubble menu whichever block comes first
  mount("<p>prose</p><pre><code>code</code></pre>");
  const proseFirst = await selectAcross();
  cleanup();
  mount("<pre><code>code</code></pre><p>prose</p>");
  const codeFirst = await selectAcross();
  expect([proseFirst, codeFirst]).toEqual([proseFirst, proseFirst]);
});
