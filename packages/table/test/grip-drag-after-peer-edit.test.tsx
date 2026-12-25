import { requestMeasure } from "@editor-components/core";
import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render, screen } from "@testing-library/react";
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
const pointer = (target: Element | Window, type: string, clientY: number) =>
  act(async () => {
    target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX: 0, clientY }), { pointerId: 1, pointerType: "mouse" }));
    // The controls measure in the view's next frame.
    requestMeasure.flush(view);
  });

// A grip's drag moves the line it pressed, wherever another peer's edit has put it since the press.
test("a grip-dragged row moves after a peer adds a row above", async () => {
  // a row dragged by its grip is the row moved, after a peer adds a row above it mid-drag
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const row = this.closest("tr");
    if (!this.closest("table")) return original.call(this);
    return new DOMRect(0, row ? row.rowIndex * 20 : 0, 100, row ? 20 : 80);
  };
  try {
    render(
      <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, table, td, tr }) => doc(table(tr(td("a")), tr(td("b")), tr(td("c")))))}>
        <Probe />
        <Editor.Content />
        <Controls />
      </Editor.Root>,
    );
    await act(async () => {});
    await pointer(window, "pointermove", 30);
    const grip = screen.getByRole("button", { name: "Row 2 options" });
    await pointer(grip, "pointerdown", 30);
    // Over "c": "b" goes after it.
    await pointer(grip, "pointermove", 50);
    expect(controls.moving).toMatchObject({ from: 1, to: 2 });
    // A peer's row "x" at the top, while the drag is held.
    await act(async () => {
      const tr = view.state.tr;
      const table = view.state.doc.firstChild!;
      addRow(tr, { table, map: TableMap.get(table), tableStart: 1, left: 0, top: 0, right: 1, bottom: 1 }, 0);
      tr.insertText("x", 4);
      view.dispatch(tr);
    });
    expect(view.state.doc.firstChild!.textContent).toBe("xabc");
    await pointer(grip, "pointerup", 50);
    // "b" was dragged; actual: "a" is moved ("xbac").
    expect(view.state.doc.firstChild!.textContent.indexOf("b")).toBeGreaterThan(view.state.doc.firstChild!.textContent.indexOf("c"));
    expect(view.state.doc.firstChild!.textContent.startsWith("xa")).toBe(true);
  } finally {
    Element.prototype.getBoundingClientRect = original;
  }
});
