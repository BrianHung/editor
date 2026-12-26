import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TableControls, type UseTableControls } from "../src/react";

afterEach(cleanup);

const rect = new DOMRect(0, 0, 10, 10);
const noDrag = { onPointerDown() {}, onPointerMove() {}, onPointerUp() {}, onPointerCancel() {}, onLostPointerCapture() {}, onClickCapture() {} };
const value = {
  hovered: { pos: 0, rect, visible: rect, row: { index: 0, count: 1, rect }, column: { index: 0, count: 1, rect } },
  header: null,
  menu: null,
  menuOpen: false,
  setMenuOpen() {},
  can: () => false,
  run() {},
  toggleHeader() {},
  append() {},
  dragging: null,
  moving: null,
  getMoveProps: () => noDrag,
  getDragProps: () => noDrag,
} as unknown as UseTableControls;

// TableControls.Grip and .Add keep the text's focus and call the app's onMouseDown too, as
// BlockHandle.Add and Toolbar.Button do, rather than replace it.
test.each(["Grip", "Add"] as const)("TableControls.%s calls the app's onMouseDown", (part) => {
  const onMouseDown = vi.fn();
  const Part = TableControls[part];
  render(
    <TableControls.Root value={value}>
      <Part axis="row" onMouseDown={onMouseDown} />
    </TableControls.Root>,
  );
  fireEvent.mouseDown(screen.getByRole("button"));
  expect(onMouseDown).toHaveBeenCalledTimes(1);
});
