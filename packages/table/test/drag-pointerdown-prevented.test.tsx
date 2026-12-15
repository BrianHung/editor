import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineTable } from "../src";
import { TableControls, useTableControls } from "../src/react";

afterEach(cleanup);
Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
Range.prototype.getBoundingClientRect = () => document.createElement("div").getBoundingClientRect();

const extension = union(defineBasicExtension(), defineTable());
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
  act(
    async () =>
      void target.dispatchEvent(
        Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 0, clientY }), { pointerId: 1, pointerType: "mouse" }),
      ),
  );

// A part runs the app's handler first and does nothing when it prevents the event (the rule the
// Grip's and Add's onClick and onMouseDown now follow). Their pointer handlers come from
// getDragProps / getMoveProps, merged after the app's, and never look at defaultPrevented: an app
// that vetoes the press still gets the drag, and its rows.
test("TableControls.Add doesn't start a drag when the app's onPointerDown prevents it", async () => {
  render(
    <Editor.Root extension={extension} defaultContent="<table><tr><td>a</td></tr></table>">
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
  // Actual: 4 rows.
  expect(view.state.doc.firstChild!.childCount).toBe(1);
});
