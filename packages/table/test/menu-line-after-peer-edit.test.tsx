import { requestMeasure } from "@editor-components/core";
import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { addRow, TableMap } from "prosemirror-tables";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { table } from "../src";
import { TableControls, type UseTableControls, useTableControls } from "../src/react";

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
let controls: UseTableControls;
function Controls() {
  controls = useTableControls();
  return (
    <TableControls.Root value={controls}>
      <TableControls.Grip axis="row" />
    </TableControls.Root>
  );
}

// The menu's line follows the cells it selected through edits: another peer adding a row above it
// while the menu is open leaves "Delete" on the row the menu opened for.
test("the open menu's line follows a row a peer adds above it", async () => {
  render(
    <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, table, td, tr }) => doc(table(tr(td("a")), tr(td("b")))))}>
      <Probe />
      <Editor.Content />
      <Controls />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => {
    window.dispatchEvent(Object.assign(new MouseEvent("pointermove", { clientX: 0, clientY: 0 }), { pointerType: "mouse" }));
    requestMeasure.flush(view);
  });
  // Unlaid out, the pointer is nearest the last row: "b".
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Row 2 options" })));
  expect(controls.menu?.line).toEqual({ axis: "row", index: 1 });
  // A peer's row at the top.
  await act(async () => {
    const tr = view.state.tr;
    const table = view.state.doc.firstChild!;
    addRow(tr, { table, map: TableMap.get(table), tableStart: 1, left: 0, top: 0, right: 1, bottom: 1 }, 0);
    view.dispatch(tr);
  });
  const [remove] = controls.lineItems([{ name: "delete", label: "Delete", command: table.removeLineAt }]);
  await act(async () => void remove!.run(view.state, view.dispatch, view));
  // "b" was the row whose menu was open.
  expect(view.state.doc.firstChild!.textContent).toBe("a");
});
