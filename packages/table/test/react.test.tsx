import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { undo } from "prosemirror-history";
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
      <TableControls.Add axis="row" />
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
  expect(controls.menu?.anchor.contextElement).toBe(grip);
  await act(async () => controls.act("duplicate"));
  expect(controls.menu).toBeNull();
  expect(view.state.doc.firstChild!.childCount).toBe(2);

  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Add a column" })));
  expect(view.state.doc.firstChild!.firstChild!.childCount).toBe(3);
});

test("a menu's action finds its table again after an edit above it", async () => {
  render(
    <Editor.Root extension={extension} defaultContent="<p>x</p><table><tr><td>a</td></tr><tr><td>b</td></tr></table>">
      <Probe />
      <Editor.Content />
      <Controls />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void window.dispatchEvent(Object.assign(new MouseEvent("pointermove", { clientX: 0, clientY: 0 }), { pointerType: "mouse" })));
  // Unlaid out, the pointer is nearest the last row.
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Row 2 options" })));
  await act(async () => void view.dispatch(view.state.tr.insertText("y", 1)));
  await act(async () => controls.act("delete"));
  expect(view.state.doc.lastChild!.textContent).toBe("a");
});

// jsdom has no PointerEvent: a MouseEvent of that name, with the pointer's id and type.
const pointer = (target: Element | Window, type: string, clientY: number) =>
  act(
    async () =>
      void target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX: 0, clientY }), { pointerId: 1, pointerType: "mouse" })),
  );

test("dragging the row bar adds rows live and keeps them as one undo step; the bar still clicks after", async () => {
  render(
    <Editor.Root extension={extension} defaultContent="<table><tr><td>a</td></tr></table>">
      <Probe />
      <Editor.Content />
      <Controls />
    </Editor.Root>,
  );
  await act(async () => {});
  await pointer(window, "pointermove", 0);
  const rows = () => view.state.doc.firstChild!.childCount;
  let bar = screen.getByRole("button", { name: "Add a row" });
  // Unlaid out, a row's step is 32px: 100px down is three rows, shown as it goes.
  await pointer(bar, "pointerdown", 0);
  await pointer(bar, "pointermove", 50);
  expect(rows()).toBe(3);
  await pointer(bar, "pointermove", 100);
  expect(rows()).toBe(4);
  await pointer(bar, "pointerup", 100);
  expect(controls.dragging).toBeNull();
  // The release's click isn't one more row.
  await act(async () => void fireEvent.click(bar));
  expect(rows()).toBe(4);
  undo(view.state, view.dispatch);
  expect(rows()).toBe(1);

  // Back on the table, its bar again: a press that doesn't move is a click, which adds one.
  await pointer(window, "pointermove", 0);
  bar = screen.getByRole("button", { name: "Add a row" });
  await pointer(bar, "pointerdown", 0);
  await pointer(bar, "pointerup", 0);
  await act(async () => void fireEvent.click(bar));
  expect(rows()).toBe(2);
  // A cancelled drag puts the table back.
  await pointer(bar, "pointerdown", 0);
  await pointer(bar, "pointermove", 60);
  expect(rows()).toBe(4);
  await pointer(bar, "pointercancel", 60);
  expect(rows()).toBe(2);
});
