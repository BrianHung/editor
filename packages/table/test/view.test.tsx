import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { docOf } from "@editor-components/test-utils";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { table as tables } from "../src";
import { table } from "../src/react";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const extension = [basicSetup(), table()];
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

function show(make: Parameters<typeof docOf>[1]) {
  render(
    <Editor.Root extensions={extension} defaultContent={docOf(extension, make)}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
}

test("a table draws its columns and a preview's new cells and rows", async () => {
  // one <col> per column after edits; a previewed resize adds cells to each row and rows under it, none of them in the document
  show(({ doc, table, td, tr }) => doc(table(tr(td("a"), td("b")), tr(td("c"), td("d")))));
  await act(async () => {});
  const cols = () => view.dom.querySelectorAll("[data-node=table] > table > colgroup > col").length;
  expect(cols()).toBe(2);
  await act(async () => void view.dispatch(view.state.tr.insertText("x", 3)));
  expect(cols()).toBe(2);
  await act(async () => void tables.previewResizeAt(0, { row: 1, column: 2 })(view.state, view.dispatch));
  const rows = [...view.dom.querySelectorAll("tbody > tr")];
  expect(rows.map((row) => row.querySelectorAll("[data-table-preview]").length)).toEqual([2, 2, 4]);
  expect(rows[2]?.hasAttribute("data-table-preview")).toBe(true);
  expect(cols()).toBe(4);
  expect(view.state.doc.firstChild?.childCount).toBe(2);
  await act(async () => void tables.previewResizeAt(0, null)(view.state, view.dispatch));
  expect(view.dom.querySelectorAll("[data-table-preview]").length).toBe(0);
  expect(cols()).toBe(2);
});

test("a sticky header follows scrolling, also after it is toggled", async () => {
  // the header row moves down as far as the page has scrolled past the table's top, and again once it is taken away and given back
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return DOMRect.fromRect(this.tagName === "TABLE" ? { y: -50, height: 200 } : { y: 0, height: 20 });
  });
  show(({ doc, table, td, th, tr }) => doc(table(tr(th("a")), tr(td("b")))));
  await act(async () => {});
  const tableElement = () => view.dom.querySelector("table")!;
  const frame = () => act(() => void vi.advanceTimersToNextFrame());
  await frame();
  expect(tableElement().getAttribute("style")).toContain("--editor-table-header-offset: 50px");
  await act(async () => void tables.toggleHeaderAt(0, "row")(view.state, view.dispatch));
  expect(tableElement().hasAttribute("data-stuck")).toBe(false);
  await act(async () => void tables.toggleHeaderAt(0, "row")(view.state, view.dispatch));
  await frame();
  expect(tableElement().hasAttribute("data-stuck")).toBe(true);
});
