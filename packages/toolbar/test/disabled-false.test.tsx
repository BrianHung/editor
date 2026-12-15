import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { act, cleanup, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { defineBubbleMenu } from "../src";
import { Toolbar } from "../src/react";

afterEach(cleanup);
const extension = union(defineBasicExtension(), defineBubbleMenu());
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

// `disabled = off ?? !runs`: an app's `disabled={busy}`, with busy false, replaces the part's own
// check, so in "view" mode (or where the command doesn't apply) the button shows as enabled. (The
// mode's dispatch filter still stops the edit.) The app's `disabled` should only add to the part's
// reasons: `off || !runs`.
test("disabled={false} doesn't enable a Toolbar.Mark in a mode that can't edit", async () => {
  render(
    <Editor.Root extension={extension} defaultContent="<p>hi</p>" mode="view">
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
  // Actual: no aria-disabled.
  expect(screen.getByRole("button", { name: "Bold" }).getAttribute("aria-disabled")).toBe("true");
});
