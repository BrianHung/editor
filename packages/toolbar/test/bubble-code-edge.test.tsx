import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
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

// The default `shouldShow` is "some text is selected, outside code". A selection that starts at
// the very end of a paragraph selects none of its text, only code, yet the paragraph counts as prose.
test("a code-only selection dragged from above has no bubble", async () => {
  // a selection of code alone, dragged from the end of the paragraph above, shows no bubble menu
  render(
    <Editor.Root extension={union(basicSetup(), bubbleMenu())} defaultContent={docOf(basicSetup(), ({ doc, p, pre }) => doc(p("prose"), pre("code")))}>
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => view.dom.focus());
  // 6 is the end of "prose"; the code block's text is 8–12.
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6, 12))));
  expect(view.state.doc.textBetween(6, 12)).toBe("code");
  expect(open).toBe(false);
});
