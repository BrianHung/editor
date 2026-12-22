import { docOf } from "@editor-components/test-utils";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { find } from "../src";
import { Find, useFind } from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

// Where the mode can't edit, find's replace doesn't apply and its buttons are off, as the toolbar's
// and the link popover's are.
test("a read-only mode disables Replace and Replace all", async () => {
  // in a mode that can't edit, Replace and Replace all are disabled and the commands don't apply
  render(
    <Editor.Root extension={union(basicSetup(), find())} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p("tea tea")))} mode="view">
      <Probe />
      <Editor.Content />
      <Bar />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void find.open(view.state, view.dispatch));
  await act(async () => void find.setQuery("tea")(view.state, view.dispatch));
  expect(find.replaceAll(view.state)).toBe(false);
  expect(screen.getByRole("button", { name: "Replace all" }).hasAttribute("data-disabled")).toBe(true);
  expect(screen.getByRole("button", { name: "Replace" }).hasAttribute("data-disabled")).toBe(true);
});

function Bar() {
  return (
    <Find.Root value={useFind()}>
      <Find.Input />
      <Find.Replace>One</Find.Replace>
      <Find.ReplaceAll>All</Find.ReplaceAll>
    </Find.Root>
  );
}
