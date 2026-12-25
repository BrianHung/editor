import { docOf } from "@editor-components/test-utils";
import { createState, plugin, union, undo } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView, useMenuItems } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Plugin, PluginKey } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useMemo } from "react";
import { afterEach, expect, test } from "vitest";
import { table } from "../src";
import { tableLineLanding } from "../src/move";
import { tableResizePreviewOf } from "../src/preview";
import { TableControls, type TableLineItem, type UseTableControls, useTableControls } from "../src/react";
import { moveTarget, measureTable } from "../src/react/drag";

afterEach(cleanup);
// jsdom has no layout for a text range: undo scrolls the restored cursor into view.
Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
Range.prototype.getBoundingClientRect = () => document.createElement("div").getBoundingClientRect();

/** How many transactions have changed the document: what another peer would receive. */
const changesKey = new PluginKey<number>("changes");
const countsChanges = plugin.of(new Plugin<number>({ key: changesKey, state: { init: () => 0, apply: (tr, n) => (tr.docChanged ? n + 1 : n) } }));
const extension = union(basicSetup(), table(), countsChanges);
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

let controls: UseTableControls;
const LINE_ITEMS: TableLineItem[] = [
  { name: "insert-before", label: "Insert above", command: (pos, line) => table.insertLineAt(pos, line, "before") },
  { name: "duplicate", label: "Duplicate", command: table.duplicateLineAt },
];
/** The open menu's items, drawn as `useMenuItems` gives them: only those offered. */
function LineMenu({ controls: { lineItems } }: { controls: UseTableControls }) {
  const items = useMenuItems(useMemo(() => lineItems(LINE_ITEMS), [lineItems]));
  return items
    .filter(({ shown }) => shown)
    .map(({ item, buttonProps }) => (
      <button key={item.name} {...buttonProps}>
        {item.label}
      </button>
    ));
}
function Controls() {
  controls = useTableControls();
  return (
    <TableControls.Root value={controls}>
      <TableControls.Grip axis="row" />
      <TableControls.Grip axis="column" />
      <TableControls.Add axis="column" />
      <TableControls.Add axis="row" />
      <LineMenu controls={controls} />
    </TableControls.Root>
  );
}

test("a grip opens its line's menu, tracking its table", async () => {
  // a grip opens its line's menu, whose actions and header switches act on that table, found again after an edit above it
  render(
    <Editor.Root
      extension={extension}
      defaultContent={docOf(extension, ({ doc, p, table, td, tr }) => doc(p("x"), table(tr(td("a"), td("b")), tr(td("c"), td("d")))))}
    >
      <Probe />
      <Editor.Content />
      <Controls />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(screen.queryByRole("button", { name: "Row 2 options" })).toBeNull();
  // jsdom lays nothing out, so every box is at 0,0: the pointer there is on the table. It has no
  // PointerEvent either: a MouseEvent of that name, with the pointer's type.
  await act(async () => void window.dispatchEvent(Object.assign(new MouseEvent("pointermove", { clientX: 0, clientY: 0 }), { pointerType: "mouse" })));

  // Unlaid out, the pointer is nearest the last row.
  const grip = screen.getByRole("button", { name: "Row 2 options" });
  await act(async () => void fireEvent.click(grip));
  expect(controls.menu?.line).toEqual({ axis: "row", index: 1 });
  expect(controls.menu?.anchor.contextElement).toBe(grip);
  await act(async () => controls.toggleHeader("row"));
  expect(controls.header).toEqual({ row: true, column: false });
  expect(screen.getByRole("button", { name: "Insert above" })).toBeTruthy();
  await act(async () => void view.dispatch(view.state.tr.insertText("y", 1)));
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Duplicate" })));
  expect(screen.queryByRole("button", { name: "Duplicate" })).toBeNull();
  expect(controls.menu).toBeNull();
  expect(view.state.doc.lastChild!.childCount).toBe(3);
  expect(view.state.doc.lastChild!.textContent).toBe("abcdcd");

  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Add a column" })));
  expect(view.state.doc.lastChild!.firstChild!.childCount).toBe(3);
});

// jsdom has no PointerEvent: a MouseEvent of that name, with the pointer's id and type.
const pointer = (target: Element | Window, type: string, clientY: number) =>
  act(
    async () =>
      void target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX: 0, clientY }), { pointerId: 1, pointerType: "mouse" })),
  );

test("after the menu closes, header switches use the hovered table", async () => {
  // once a table's menu closes, the header switches act on the table under the pointer
  // Laid out by hand: two tables of one 20px row, the second 100px down.
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const table = this.closest("table");
    if (!table) return original.call(this);
    return new DOMRect(0, [...view.dom.querySelectorAll("table")].indexOf(table) * 100, 100, 20);
  };
  try {
    render(
      <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, table, td, tr }) => doc(table(tr(td("a"))), table(tr(td("b")))))}>
        <Probe />
        <Editor.Content />
        <Controls />
      </Editor.Root>,
    );
    await act(async () => {});
    const headed = () => [...view.dom.querySelectorAll("table")].map((table) => table.querySelector("th") !== null);
    await pointer(window, "pointermove", 10);
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Row 1 options" })));
    expect(controls.menu).not.toBeNull();
    await act(async () => controls.setMenuOpen(false));
    await pointer(window, "pointermove", 110);
    await act(async () => controls.toggleHeader("row"));
    expect(headed()).toEqual([false, true]);
  } finally {
    Element.prototype.getBoundingClientRect = original;
  }
});

test("the row bar previews rows, then adds them in one step", async () => {
  // dragging the row bar previews rows in this editor alone, then adds them in one transaction and one undo step; the bar still clicks after
  render(
    <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, table, td, tr }) => doc(table(tr(td("a")))))}>
      <Probe />
      <Editor.Content />
      <Controls />
    </Editor.Root>,
  );
  await act(async () => {});
  await pointer(window, "pointermove", 0);
  const rows = () => view.state.doc.firstChild!.childCount;
  const previewed = () => view.dom.querySelectorAll("tr[data-table-preview]").length;
  const changes = () => changesKey.getState(view.state)!;
  const before = changes();
  let bar = screen.getByRole("button", { name: "Add a row" });
  // Unlaid out, a row's step is 32px: 100px down is three rows, shown as it goes and not yet made.
  await pointer(bar, "pointerdown", 0);
  await pointer(bar, "pointermove", 50);
  expect(previewed()).toBe(2);
  await pointer(bar, "pointermove", 100);
  expect(previewed()).toBe(3);
  expect(rows()).toBe(1);
  expect(changes()).toBe(before);
  await pointer(bar, "pointerup", 100);
  expect(controls.dragging).toBeNull();
  expect(tableResizePreviewOf(view.state)).toBeNull();
  expect(previewed()).toBe(0);
  expect(rows()).toBe(4);
  expect(changes()).toBe(before + 1);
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
  // A cancelled drag leaves the table as it was, having changed nothing.
  const kept = changes();
  await pointer(bar, "pointerdown", 0);
  await pointer(bar, "pointermove", 60);
  expect(previewed()).toBe(2);
  await pointer(bar, "pointercancel", 60);
  expect(previewed()).toBe(0);
  expect(rows()).toBe(2);
  expect(changes()).toBe(kept);
});

test("a row grip drag moves the row in one undo step", async () => {
  // dragging a row's grip moves the row where it's dropped, in one undo step; a press that doesn't move still opens the menu
  // Laid out by hand: rows 20px tall, one under another, as wide as the table.
  const box = (el: Element) => {
    const row = el.closest("tr");
    const top = row ? row.rowIndex * 20 : 0;
    return new DOMRect(0, top, 100, row ? 20 : 60);
  };
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return this.closest("table") ? box(this) : original.call(this);
  };
  try {
    render(
      <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, table, td, tr }) => doc(table(tr(td("a")), tr(td("b")), tr(td("c")))))}>
        <Probe />
        <Editor.Content />
        <Controls />
      </Editor.Root>,
    );
    await act(async () => {});
    const text = () => view.state.doc.firstChild!.textContent;
    await pointer(window, "pointermove", 10);
    const grip = screen.getByRole("button", { name: "Row 1 options" });
    await pointer(grip, "pointerdown", 10);
    await pointer(grip, "pointermove", 50);
    expect(controls.moving).toMatchObject({ axis: "row", from: 0, to: 2 });
    // The line it drops on is the far edge of the row it's over.
    expect(controls.moving?.anchor.getBoundingClientRect().top).toBe(60);
    await pointer(grip, "pointerup", 50);
    expect(controls.moving).toBeNull();
    expect(text()).toBe("bca");
    // The release's click doesn't open the menu.
    await act(async () => void fireEvent.click(grip));
    expect(controls.menu).toBeNull();
    undo(view.state, view.dispatch);
    expect(text()).toBe("abc");

    // A press that doesn't move is a click.
    await pointer(window, "pointermove", 10);
    const again = screen.getByRole("button", { name: "Row 1 options" });
    await pointer(again, "pointerdown", 10);
    await pointer(again, "pointerup", 10);
    await act(async () => void fireEvent.click(again));
    expect(controls.menu?.line).toEqual({ axis: "row", index: 0 });
    expect(text()).toBe("abc");
  } finally {
    Element.prototype.getBoundingClientRect = original;
  }
});

test("the hovered column counts merged cells as TableMap does", async () => {
  // with a merged cell in the first row, the column under the pointer is the table's column, as TableMap counts them
  // Three columns 100px wide; the first row's first cell spans two of them.
  const box = (el: Element) => {
    if (el.nodeName === "TD") {
      const cell = el as HTMLTableCellElement;
      let left = 0;
      for (let prev = cell.previousElementSibling; prev; prev = prev.previousElementSibling) left += (prev as HTMLTableCellElement).colSpan;
      const row = cell.closest("tr");
      return new DOMRect(left * 100, (row?.rowIndex ?? 0) * 20, cell.colSpan * 100, 20);
    }
    const row = el.closest("tr");
    return new DOMRect(0, row ? row.rowIndex * 20 : 0, 300, row ? 20 : 40);
  };
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return this.closest("table") ? box(this) : original.call(this);
  };
  try {
    render(
      <Editor.Root extension={extension} defaultContent={'<table><tr><td colspan="2">a</td><td>b</td></tr><tr><td>c</td><td>d</td><td>e</td></tr></table>'}>
        <Probe />
        <Editor.Content />
        <Controls />
      </Editor.Root>,
    );
    await act(async () => {});
    const table = view.dom.querySelector("table");
    if (!table) throw new Error("No table");
    const hovered = measureTable(view, table, 250, 30);
    expect(hovered?.column).toMatchObject({ index: 2, count: 3 });
    expect(hovered?.column.rect.left).toBe(200);
    expect(moveTarget(table, "column", 0, 150, 30)?.to).toBe(1);
  } finally {
    Element.prototype.getBoundingClientRect = original;
  }
});

test("a row dragged over merged rows lands past them", () => {
  // a row dragged over rows merged together lands past them, and its drop line is drawn there
  // Four rows 20px high; rows 1 and 2 merged in the first column.
  const html = '<table><tr><td>a</td><td>b</td></tr><tr><td rowspan="2">c</td><td>d</td></tr><tr><td>e</td></tr><tr><td>f</td><td>g</td></tr></table>';
  let state = createState(extension, { content: html });
  const node = state.doc.firstChild!;
  // Row 0 dropped on row 1 goes after row 2, the row merged with it.
  expect(tableLineLanding(node, "row", 0, 1)?.at).toBe(3);
  expect(tableLineLanding(node, "row", 3, 3)).toBeNull();
  const element = document.createElement("div");
  element.innerHTML = html;
  const dom = element.querySelector("table")!;
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const row = this.closest("tr");
    return new DOMRect(0, row ? row.rowIndex * 20 : 0, 200, row ? 20 : 80);
  };
  try {
    const landing = (to: number) => tableLineLanding(node, "row", 0, to)?.at ?? null;
    expect(moveTarget(dom, "row", 0, 10, 30, landing)?.anchor.getBoundingClientRect().top).toBe(60);
    // Without the landing, the edge after the row under the pointer.
    expect(moveTarget(dom, "row", 0, 10, 30)?.anchor.getBoundingClientRect().top).toBe(40);
  } finally {
    Element.prototype.getBoundingClientRect = original;
  }
  // And the move puts it there.
  table.moveLineAt(0, { axis: "row", index: 0 }, 1)(state, (tr) => (state = state.apply(tr)));
  expect(state.doc.firstChild!.child(2).textContent).toBe("ab");
});
