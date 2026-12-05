import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineTable } from "../src";
import { TableControls } from "../src/react";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineTable());
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

test("hovering a table shows its grips and + bars; a grip's menu acts on its line and closes", async () => {
  render(
    <Editor.Root extension={extension} defaultContent="<table><tr><td>a</td><td>b</td></tr></table>">
      <Probe />
      <Editor.Content />
      <TableControls.Root>
        <TableControls.Grip axis="row" />
        <TableControls.Grip axis="column" />
        <TableControls.Add axis="row" />
        <TableControls.Add axis="column" />
        <TableControls.Menu>
          <TableControls.MenuItem action="duplicate">Duplicate</TableControls.MenuItem>
          <TableControls.MenuItem action="delete">Delete</TableControls.MenuItem>
        </TableControls.Menu>
      </TableControls.Root>
    </Editor.Root>,
  );
  await act(async () => {});
  expect(screen.queryByRole("button", { name: "Row 1 options" })).toBeNull();
  // jsdom lays nothing out, so every box is at 0,0: the pointer there is on the table.
  await act(async () => {
    // jsdom has no PointerEvent: a MouseEvent of that name, with the pointer's type.
    const move = Object.assign(new MouseEvent("pointermove", { clientX: 0, clientY: 0 }), { pointerType: "mouse" });
    window.dispatchEvent(move);
  });
  expect(screen.getByRole("button", { name: /^Column \d options$/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Add a column" })).toBeTruthy();

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Row 1 options" }));
  });
  const menu = screen.getByRole("menu", { name: "Row 1" });
  expect(menu.getAttribute("data-axis")).toBe("row");
  // The table's only row can't be deleted.
  expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Duplicate" }));
  await act(async () => {
    fireEvent.click(screen.getByRole("menuitem", { name: "Duplicate" }));
  });
  expect(screen.queryByRole("menu")).toBeNull();
  expect(view.state.doc.firstChild!.childCount).toBe(2);
  expect(view.state.doc.firstChild!.lastChild!.textContent).toBe("ab");

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Add a column" }));
  });
  expect(view.state.doc.firstChild!.firstChild!.childCount).toBe(3);

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /^Column \d options$/ }));
  });
  await act(async () => {
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  });
  expect(screen.queryByRole("menu")).toBeNull();
});
