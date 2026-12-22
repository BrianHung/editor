import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { BlockSelection, blockSelection } from "../src";
import { type UseSelectedBlocks, useSelectedBlocks } from "../src/react";

afterEach(cleanup);

let view: EditorView;
let selected: UseSelectedBlocks | null = null;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  selected = useSelectedBlocks();
  return null;
}

test("useSelectedBlocks counts list items, not the list", async () => {
  // useSelectedBlocks counts the blocks the selection holds: both items of a list are two, not the list
  render(
    <Editor.Root
      extension={union(basicSetup(), blockSelection({ marquee: false }))}
      defaultContent={docOf(basicSetup(), ({ doc, li, p, ul }) => doc(ul(li(p("a")), li(p("b")))))}
    >
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  // The list starts at 0; its items at 1 and at 6.
  act(() => view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, 1, 6))));
  expect(selected).toMatchObject({ from: 1, to: 11, startIndex: 0, endIndex: 2, count: 2 });
  expect(selected?.parent.type.name).toBe("bullet_list");
});
