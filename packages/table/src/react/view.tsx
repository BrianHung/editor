import { nodeComponents } from "@editor-components/core/binding";
import { type NodeViewComponentProps, useEditorState } from "@editor-components/react";
import { useIsomorphicLayoutEffect } from "@editor-components/react/utils";
import type { TableCellTag, TableResizePreview } from "@editor-components/table";
import { hasTableHeader, placeHeader, stickyHeaderOffset, tablePreviewParts, tableResizePreviewOf, tableSettings, writeColumns } from "#internal";
import { useMergedDOMRefs, useNodePos } from "@handlewithcare/react-prosemirror";
import type { EditorState } from "prosemirror-state";
import { createContext, forwardRef, useContext, useEffect, useMemo, useRef } from "react";

/** The cells a previewed resize adds at the end of each row, by where the row starts: what the table's view gives its rows. */
const PreviewCells = createContext<ReadonlyMap<number, readonly TableCellTag[]> | null>(null);

/** What a new cell holds: nothing to edit, a line high. */
function PreviewCell({ tag: Cell }: { tag: TableCellTag }) {
  return (
    <Cell data-table-preview="" contentEditable={false}>
      <p>
        <br />
      </p>
    </Cell>
  );
}

const settingsOf = (state: EditorState) => tableSettings.get(state);

const samePreview = (a: TableResizePreview | null, b: TableResizePreview | null) =>
  a === b || (!!a && !!b && a.pos === b.pos && a.row === b.row && a.column === b.column);

/** Keeps its header row in view: while it has one and `on`, it follows the page's scrolling, once a frame. */
function useStickyHeader(on: boolean, area: { current: HTMLElement | null }, table: { current: HTMLTableElement | null }) {
  useEffect(() => {
    const dom = area.current;
    const win = dom?.ownerDocument.defaultView;
    if (!on || !dom || !win) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const element = table.current;
      const row = element?.tBodies[0]?.firstElementChild;
      if (element) placeHeader(element, row && dom.isConnected ? stickyHeaderOffset(dom, element, row) : 0);
    };
    const schedule = () => {
      if (!frame) frame = win.requestAnimationFrame(measure);
    };
    win.addEventListener("scroll", schedule, { capture: true, passive: true });
    win.addEventListener("resize", schedule, { passive: true });
    schedule();
    return () => {
      win.removeEventListener("scroll", schedule, { capture: true });
      win.removeEventListener("resize", schedule);
      win.cancelAnimationFrame(frame);
      if (table.current) placeHeader(table.current, 0);
    };
  }, [on, area, table]);
}

/**
 * A table in its scroll area, `<div data-node="table">` inside the node's element, its columns' widths on its `<colgroup>`
 * (prosemirror-tables' `updateColumnsOnResize`), and its header row kept in view as it scrolls, with
 * `--editor-table-header-offset` and `data-stuck` on the `<table>`. Rows a previewed resize adds
 * (`table.previewResizeAt`) are drawn under its own, `[data-table-preview]`, with nothing to edit.
 */
export const TableView = forwardRef<HTMLDivElement, NodeViewComponentProps>(function TableView({ nodeProps, children, ...props }, ref) {
  const { node, contentDOMRef } = nodeProps;
  const pos = useNodePos();
  const { stickyHeader, minColumnWidth } = useEditorState(settingsOf);
  const preview = useEditorState((state: EditorState) => {
    const at = tableResizePreviewOf(state);
    return at?.pos === pos ? at : null;
  }, samePreview);
  const parts = useMemo(() => tablePreviewParts(node, preview), [node, preview]);
  const area = useRef<HTMLDivElement | null>(null);
  const table = useRef<HTMLTableElement | null>(null);
  const colgroup = useRef<HTMLTableColElement | null>(null);
  const added = preview?.column ?? 0;
  useIsomorphicLayoutEffect(() => {
    if (colgroup.current && table.current) writeColumns(node, colgroup.current, table.current, minColumnWidth, added);
  }, [node, minColumnWidth, added]);
  useStickyHeader(stickyHeader && hasTableHeader(node, "row"), area, table);
  const cells = useMemo(() => {
    if (!parts.cells.length) return null;
    const byRow = new Map<number, readonly TableCellTag[]>();
    node.forEach((_, offset, i) => {
      const tags = parts.cells[i];
      if (tags?.length) byRow.set(pos + 1 + offset, tags);
    });
    return byRow;
  }, [node, pos, parts]);
  return (
    // The node's element takes the look's attributes; its child is the scroll area, as looks select it.
    <div {...props} ref={ref}>
      <div ref={area} data-node="table">
        <table ref={table}>
          <colgroup ref={colgroup} />
          <tbody ref={contentDOMRef}>
            <PreviewCells.Provider value={cells}>{children}</PreviewCells.Provider>
            {parts.rows.map((row, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: new rows are the table's last lines, in order.
              <tr key={i} data-table-preview="" contentEditable={false}>
                {row.map((tag, c) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a row's cells are its columns, in order.
                  <PreviewCell key={c} tag={tag} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

/** A table's row, with the cells a previewed resize adds at its end. */
export const TableRowView = forwardRef<HTMLTableRowElement, NodeViewComponentProps>(function TableRowView({ nodeProps, children, ...props }, ref) {
  const pos = useNodePos();
  const added = useContext(PreviewCells)?.get(pos);
  return (
    <tr {...props} ref={useMergedDOMRefs(ref, nodeProps.contentDOMRef)}>
      {children}
      {added?.map((tag, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: new cells are the row's last, in order.
        <PreviewCell key={i} tag={tag} />
      ))}
    </tr>
  );
});

/** `table()`'s tables and rows, drawn with React. */
export const tableViews = nodeComponents.of({ table: TableView, table_row: TableRowView });
