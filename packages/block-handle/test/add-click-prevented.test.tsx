import { docOf } from "@editor-components/test-utils";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { blockHandle } from "../src";
import { BlockHandle, useBlockHandle } from "../src/react";

afterEach(cleanup);
Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
Range.prototype.getBoundingClientRect = () => new DOMRect();

const extension = union(basicSetup(), blockHandle());
let view: EditorView;

function Handle() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  const handle = useBlockHandle();
  return (
    <BlockHandle.Root value={handle}>
      <BlockHandle.Add onClick={(e) => e.preventDefault()} />
    </BlockHandle.Root>
  );
}

// The app's onClick runs first, and its preventDefault vetoes the block BlockHandle.Add would add,
// as it does Toolbar.Button's command.
test("BlockHandle.Add respects a prevented onClick", async () => {
  render(
    <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("one"), p("two")))}>
      <Editor.Content />
      <Handle />
    </Editor.Root>,
  );
  await act(async () => {});
  view.posAtCoords = () => ({ pos: 1, inside: -1, affinity: 0 });
  await act(async () => {
    view.dom.dispatchEvent(new MouseEvent("mousemove", { clientX: 1, clientY: 1 }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Add a block below" })));
  expect(view.state.doc.childCount).toBe(2);
});
