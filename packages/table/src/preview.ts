import { type Command, Effect, Facet, facetValue } from "@editor-components/core";
import { changedMapping, mapPos, skipHistory } from "@editor-components/core/internal";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { columnIsHeader, rowIsHeader, TableMap, addColumn, addRow, removeColumn, removeRow, type TableRect } from "prosemirror-tables";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Node } from "prosemirror-model";

/** A row or a column. */
export type TableAxis = "row" | "column";

/** The table at `pos`, or null when there is none (or `pos` is outside the document). */
export function tableNodeAt(doc: Node, pos: number) {
  const node = pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;
  return node?.type.spec.tableRole === "table" ? node : null;
}

/** The whole table at `tablePos` as prosemirror-tables' `TableRect`, or null when there is none. */
export function tableRect(doc: Node, tablePos: number): TableRect | null {
  const table = tableNodeAt(doc, tablePos);
  if (!table) return null;
  const map = TableMap.get(table);
  return { table, map, tableStart: tablePos + 1, left: 0, top: 0, right: map.width, bottom: map.height };
}

/** Whether a cell holds nothing: no text, no inline node, at most one empty textblock. */
const emptyCell = (cell: Node) => {
  const only = cell.childCount === 1 ? cell.firstChild : null;
  return cell.content.size === 0 || (!!only && only.isTextblock && only.content.size === 0);
};

/** Whether every cell of a row (or column) of the table is empty. */
function emptyLine(table: Node, map: TableMap, axis: TableAxis, line: number): boolean {
  const across = axis === "row" ? map.width : map.height;
  for (let i = 0; i < across; i++) {
    const cell = table.nodeAt(axis === "row" ? map.positionAt(line, i, table) : map.positionAt(i, line, table));
    if (!cell || !emptyCell(cell)) return false;
  }
  return true;
}

/** How many of the table's last rows (or columns) are empty, never counting its first. */
function emptyAtEnd(table: Node, axis: TableAxis): number {
  const map = TableMap.get(table);
  let line = (axis === "row" ? map.height : map.width) - 1;
  while (line >= 1 && emptyLine(table, map, axis, line)) line--;
  return (axis === "row" ? map.height : map.width) - 1 - line;
}

/** How many rows and columns to add at a table's end (negative: empty ones to remove). */
export interface TableResize {
  row?: number | undefined;
  column?: number | undefined;
}

/**
 * How many lines `table.resize` would really add or remove at the end of the table at `tablePos`: no
 * more empty ones than there are, and never the first. Null when there is no table there.
 */
export function resizedBy(doc: Node, tablePos: number, { row = 0, column = 0 }: TableResize): { row: number; column: number } | null {
  const table = tableNodeAt(doc, tablePos);
  if (!table) return null;
  const lines = (axis: TableAxis, delta: number) => (delta >= 0 ? delta : Math.max(delta, 0 - emptyAtEnd(table, axis)));
  return { row: lines("row", row), column: lines("column", column) };
}

/**
 * A transaction of `state`'s that adds lines at the end of the table at `tablePos`, or removes them,
 * by as many as `resizedBy` says. Columns go in first, against the table as the transaction found
 * it: prosemirror-tables' `addColumn` maps its positions through all of a transaction's steps, so
 * each lands after the one before.
 */
export function resizeTransaction(state: EditorState, tablePos: number, by: { row: number; column: number }): Transaction {
  const tr = state.tr;
  const found = tableRect(tr.doc, tablePos);
  if (!found) return tr;
  for (let i = 0; i < by.column; i++) addColumn(tr, found, found.map.width);
  for (let i = 0; i > by.column; i--) {
    const rect = tableRect(tr.doc, tablePos);
    if (rect) removeColumn(tr, rect, rect.map.width - 1);
  }
  for (let i = 0; i < by.row; i++) {
    const rect = tableRect(tr.doc, tablePos);
    if (rect) addRow(tr, rect, rect.map.height);
  }
  for (let i = 0; i > by.row; i--) {
    const rect = tableRect(tr.doc, tablePos);
    if (rect) removeRow(tr, rect, rect.map.height - 1);
  }
  return tr;
}

/** A resize shown before it is made: the table's position, and how many lines it adds (negative: removes) on each axis. */
export interface TableResizePreview {
  pos: number;
  row: number;
  column: number;
}

/** The decoration on a previewed table, which its view reads to size its columns. */
export interface TablePreviewSpec {
  tablePreview: { column: number };
}

export const previewKey = new PluginKey<TableResizePreview | null>("tableResizePreview");
/** Sets the preview, or ends it with null. */
export const setPreview = Effect.define<TableResizePreview | null>({
  name: "setPreview",
  map: (preview, mapping) => {
    if (!preview) return null;
    const pos = mapPos(preview.pos, mapping);
    return pos === undefined ? undefined : { ...preview, pos };
  },
});

/**
 * Show what `table.resize(tablePos, resize)` would do without doing it: rows and columns it adds are
 * drawn as decorations, and empty ones it removes are hidden, while the document stays as it is. What
 * the "+" bars show while they are dragged. It is this editor's own state, so other peers see nothing
 * until `table.resize` makes the change, which also ends the preview. `null` ends it without a change.
 */
export const previewTableResize =
  (tablePos: number, resize: TableResize | null): Command =>
  (state, dispatch) => {
    let next: TableResizePreview | null = null;
    if (resize) {
      const by = resizedBy(state.doc, tablePos, resize);
      if (!by) return false;
      next = { pos: tablePos, ...by };
    }
    const current = previewKey.getState(state) ?? null;
    if (same(current, next)) return true;
    dispatch?.(skipHistory(Effect.add(state.tr, setPreview.of(next))));
    return true;
  };

/** The resize being previewed, as it would turn out: lines with something in them aren't removed. */
export function tableResizePreviewOf(state: EditorState): TableResizePreview | null {
  return previewKey.getState(state) ?? null;
}

const same = (a: TableResizePreview | null, b: TableResizePreview | null) =>
  a === b || (!!a && !!b && a.pos === b.pos && a.row === b.row && a.column === b.column);

/** A cell's tag: a header cell or a data cell. */
export type TableCellTag = "td" | "th";

/** What a previewed resize adds at a widget: a cell at the end of a row, or a row of cells under the table. */
export type TablePreviewPart = { cell: TableCellTag } | { row: readonly TableCellTag[] };

/** A widget for a previewed part, at `pos` with `spec` (its side and key). */
export type TablePreviewWidget = (pos: number, part: TablePreviewPart, spec: { side: number; key: string }) => Decoration;

/** A new cell, drawn: `data-table-preview` on it, and nothing in it to edit. */
function previewCell(doc: Document, tag: TableCellTag) {
  const el = doc.createElement(tag);
  el.setAttribute("data-table-preview", "");
  el.appendChild(doc.createElement("p")).appendChild(doc.createElement("br"));
  return el;
}

/** The part as DOM: the cell, or a row of them. */
function drawPart(doc: Document, part: TablePreviewPart) {
  if ("cell" in part) return previewCell(doc, part.cell);
  const tr = doc.createElement("tr");
  tr.setAttribute("data-table-preview", "");
  for (const tag of part.row) tr.appendChild(previewCell(doc, tag));
  return tr;
}

/**
 * How the preview's parts are drawn: by default, ProseMirror widgets of plain DOM. An editor that
 * wraps such a widget in an element of its own, as react-prosemirror does in a `<span>`, which a
 * table can't hold, gives widgets of its own (`@editor-components/table/react` does for React).
 */
export const tablePreviewWidget = Facet.define<TablePreviewWidget, TablePreviewWidget>({
  name: "tablePreviewWidget",
  combine: (inputs) =>
    inputs[0] ?? ((pos, part, spec) => Decoration.widget(pos, (view) => drawPart(view.dom.ownerDocument, part), { ...spec, ignoreSelection: true })),
});

const hidden = { "data-table-preview": "removed", style: "display: none" };

/**
 * The preview's decorations: a widget for each cell a new column adds to a row and for each new row,
 * the removed rows and cells hidden, and on the table a spec its view sizes its columns from. New
 * cells are header cells where prosemirror-tables' own add would make them so.
 */
function decorate(state: EditorState, preview: TableResizePreview): DecorationSet {
  const table = state.doc.nodeAt(preview.pos);
  if (table?.type.spec.tableRole !== "table") return DecorationSet.empty;
  const map = TableMap.get(table);
  const start = preview.pos + 1;
  const rows = map.height + Math.min(preview.row, 0);
  const columns = map.width + Math.min(preview.column, 0);
  const spec: TablePreviewSpec = { tablePreview: { column: preview.column } };
  const decorations: Decoration[] = [Decoration.node(preview.pos, preview.pos + table.nodeSize, {}, spec)];
  const widget = facetValue(state, tablePreviewWidget);
  const tag = (pos: number | undefined) => (pos !== undefined && table.nodeAt(pos)?.type.spec.tableRole === "header_cell" ? "th" : "td");
  const lastColumnHeader = columnIsHeader(map, table, map.width - 1);

  let rowPos = start;
  table.forEach((row, _, r) => {
    if (r >= rows) {
      decorations.push(Decoration.node(rowPos, rowPos + row.nodeSize, hidden));
    } else {
      for (let c = columns; c < map.width; c++) {
        const at = map.map[r * map.width + c];
        const cell = at === undefined ? null : table.nodeAt(at);
        if (at === undefined || !cell) continue;
        const rect = map.findCell(at);
        // A cell merged across the edge starts before it, and stays.
        if (rect.left === c && rect.top === r) decorations.push(Decoration.node(start + at, start + at + cell.nodeSize, hidden));
      }
      const kind = lastColumnHeader ? "td" : tag(map.map[r * map.width + columns - 1]);
      for (let i = 0; i < preview.column; i++) {
        decorations.push(widget(rowPos + row.nodeSize - 1, { cell: kind }, { side: i + 1, key: `table-preview-cell-${kind}-${i}` }));
      }
    }
    rowPos += row.nodeSize;
  });

  if (preview.row > 0) {
    const lastRowHeader = rowIsHeader(map, table, map.height - 1);
    const kinds = Array.from({ length: columns + Math.max(preview.column, 0) }, (_, c) =>
      lastRowHeader || c >= columns ? "td" : tag(map.map[(map.height - 1) * map.width + c]),
    );
    for (let i = 0; i < preview.row; i++) {
      decorations.push(widget(start + table.content.size, { row: kinds }, { side: i + 1, key: `table-preview-row-${kinds.join()}-${i}` }));
    }
  }
  return DecorationSet.create(state.doc, decorations);
}

/**
 * The resize being previewed: kept in plugin state, mapped through every change (another peer's edit
 * above the table moves it), and drawn as decorations. A change to the table itself works out again
 * what it shows, as only empty lines at the end can be taken off; it ends when the table goes.
 */
export const previewPlugin = new Plugin<TableResizePreview | null>({
  key: previewKey,
  state: {
    init: () => null,
    apply(tr, value) {
      if (Effect.valuesOf(tr, setPreview).length > 0) return Effect.valuesOf(tr, setPreview).at(-1) ?? null;
      if (!value || !tr.docChanged) return value;
      const pos = changedMapping(tr).mapResult(value.pos, 1);
      if (pos.deleted) return null;
      const next = { ...value, pos: pos.pos };
      // The table changed under the preview (another peer typed in it): what it shows is worked out again.
      const by = resizedBy(tr.doc, next.pos, { row: value.row, column: value.column });
      return by ? { ...next, ...by } : null;
    },
  },
  props: {
    decorations(state) {
      const preview = previewKey.getState(state);
      return preview ? decorate(state, preview) : null;
    },
  },
});
