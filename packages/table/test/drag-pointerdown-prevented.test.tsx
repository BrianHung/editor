import { requestMeasure } from "@editor-components/core";
import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { table } from "../src";
import { TableControls, useTableControls } from "../src/react";

afterEach(cleanup);
Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
Range.prototype.getBoundingClientRect = () => document.createElement("div").getBoundingClientRect();

const extension = [basicSetup(), table()];
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}
function Controls() {
  const controls = useTableControls();
  return (
    <TableControls.Root value={controls}>
      <TableControls.Add axis="row" onPointerDown={(e) => e.preventDefault()} />
    </TableControls.Root>
  );
}
const pointer = (target: Element | Window, type: string, clientY: number) =>
  act(async () => {
    target.dispatchEvent(
      Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 0, clientY }), { pointerId: 1, pointerType: "mouse" }),
    );
    // The controls measure in the view's next frame.
    requestMeasure.flush(view);
  });

// A part runs the app's handler first and does nothing when it prevents the event: a press the app
// takes on a grip, a "+" bar or the corner starts no drag.
test("TableControls.Add respects a prevented onPointerDown", async () => {
  render(
    <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, table, td, tr }) => doc(table(tr(td("a")))))}>
      <Probe />
      <Editor.Content />
      <Controls />
    </Editor.Root>,
  );
  await act(async () => {});
  await pointer(window, "pointermove", 0);
  const bar = screen.getByRole("button", { name: "Add a row" });
  await pointer(bar, "pointerdown", 0);
  await pointer(bar, "pointermove", 100);
  await pointer(bar, "pointerup", 100);
  expect(view.state.doc.firstChild!.childCount).toBe(1);
});
