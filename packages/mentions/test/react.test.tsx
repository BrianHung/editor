import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineMentions } from "../src";
import { defineMentionViews } from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

test("MentionView shows the prefix and label, its state as data-*, and data-selected while selected", async () => {
  render(
    <Editor.Root
      extension={union(defineBasicExtension(), defineMentions(), defineMentionViews())}
      defaultContent='<p>hi <span data-mention data-kind="person" data-id="u1">@Ada</span></p>'
    >
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  const chip = document.querySelector("[data-mention]")!;
  expect(chip.textContent).toBe("@Ada");
  expect(chip.querySelector("[data-mention-prefix]")?.textContent).toBe("@");
  expect(chip.getAttribute("data-kind")).toBe("person");
  expect(chip.getAttribute("data-id")).toBe("u1");
  expect(chip.getAttribute("contenteditable")).toBe("false");
  expect(chip.hasAttribute("data-selected")).toBe(false);

  await act(async () => view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 4))));
  expect(chip.hasAttribute("data-selected")).toBe(true);
});
