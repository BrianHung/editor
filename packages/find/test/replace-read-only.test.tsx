import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { setFindQuery, openFind } from "@editor-components/find";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineFind, replaceAllMatches } from "../src";
import { Find, useFind } from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

// Toolbar.Button and LinkPopover's Edit and Remove are disabled where the mode can't edit; find's
// Replace and Replace all stay enabled in "view" (only `!total` disables them), and the commands
// say they apply, so a read-only find bar offers replacing that the mode's filter then drops.
test("in a mode that can't edit, Replace and Replace all are disabled and the commands don't apply", async () => {
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineFind())} defaultContent="<p>tea tea</p>" mode="view">
      <Probe />
      <Editor.Content />
      <Bar />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void openFind(view.state, view.dispatch));
  await act(async () => void setFindQuery("tea")(view.state, view.dispatch));
  expect(replaceAllMatches(view.state)).toBe(false);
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
