import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineTable } from "../src";
import { TableControls, type UseTableControls, useTableControls } from "../src/react";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineTable());
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

let controls: UseTableControls;
function Controls() {
  controls = useTableControls();
  return (
    <TableControls.Root controls={controls}>
      <TableControls.Grip axis="row" />
      <TableControls.Grip axis="column" />
      <TableControls.Add axis="column" />
    </TableControls.Root>
  );
}

test("hovering a table shows its grips; a grip opens its line's menu, whose actions act on that line", async () => {
  render(
    <Editor.Root extension={extension} defaultContent="<table><tr><td>a</td><td>b</td></tr></table>">
      <Probe />
      <Editor.Content />
      <Controls />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(screen.queryByRole("button", { name: "Row 1 options" })).toBeNull();
  // jsdom lays nothing out, so every box is at 0,0: the pointer there is on the table. It has no
  // PointerEvent either: a MouseEvent of that name, with the pointer's type.
  await act(async () => void window.dispatchEvent(Object.assign(new MouseEvent("pointermove", { clientX: 0, clientY: 0 }), { pointerType: "mouse" })));

  const grip = screen.getByRole("button", { name: "Row 1 options" });
  await act(async () => void fireEvent.click(grip));
  expect(controls.menu?.line).toEqual({ axis: "row", index: 0 });
  expect(controls.menu?.anchor).toBe(grip);
  await act(async () => controls.act("duplicate"));
  expect(controls.menu).toBeNull();
  expect(view.state.doc.firstChild!.childCount).toBe(2);

  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Add a column" })));
  expect(view.state.doc.firstChild!.firstChild!.childCount).toBe(3);
});
