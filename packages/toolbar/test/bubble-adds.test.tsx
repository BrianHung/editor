import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { bubbleMenu, bubbleMenuOf } from "../src";
import { useBubbleMenu } from "../src/react";

afterEach(cleanup);
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

let view: EditorView;
const opened: boolean[] = [];
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  opened.push(useBubbleMenu().open);
  return null;
}

test("useBubbleMenu adds bubbleMenu, closed until the editor has it", async () => {
  // under Editor.Root the hook adds its extension, renders closed before it lands, and opens over a selection after
  render(
    <Editor.Root extension={basicSetup()} defaultContent="<p>some text</p>">
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(opened[0]).toBe(false);
  expect(bubbleMenuOf(view.state)).not.toBeNull();
  await act(async () => view.dom.focus());
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5))));
  expect(opened.at(-1)).toBe(true);
});

test("bubbleMenu is one extension, so a hook and the app adding it add it once", () => {
  expect(bubbleMenu()).toBe(bubbleMenu());
});
