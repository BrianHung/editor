import { docOf } from "@editor-components/test-utils";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { act, cleanup, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { bubbleMenu } from "../src";
import { Toolbar } from "../src/react";

afterEach(cleanup);
const extension = union(basicSetup(), bubbleMenu());
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

// An app's `disabled` only adds to a part's own reasons: `disabled={false}` doesn't turn on a
// button whose mode can't edit.
test("disabled={false} doesn't enable a read-only Toolbar.Mark", async () => {
  render(
    <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hi")))} mode="view">
      <Probe />
      <Editor.Content />
      <Toolbar.Root aria-label="Format">
        <Toolbar.Mark mark="strong" disabled={false}>
          Bold
        </Toolbar.Mark>
      </Toolbar.Root>
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 3))));
  expect(screen.getByRole("button", { name: "Bold" }).getAttribute("aria-disabled")).toBe("true");
});
