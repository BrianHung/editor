import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { TableMap } from "prosemirror-tables";
import { Decoration, DecorationSet } from "prosemirror-view";
import { resizedBy, type TableResize } from "./resize";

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

/**
 * Show what `resizeTable(tablePos, resize)` would do without doing it: rows and columns it adds are
 * drawn as decorations, and empty ones it removes are hidden, while the document stays as it is. What
 * the "+" bars show while they are dragged. It is this editor's own state, so other peers see nothing
 * until `resizeTable` makes the change, which also ends the preview. `null` ends it without a change.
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
    dispatch?.(state.tr.setMeta(previewKey, next).setMeta("addToHistory", false));
    return true;
  };

/** The resize being previewed, as it would turn out: lines with something in them aren't removed. */
export function tableResizePreview(state: EditorState): TableResizePreview | null {
  return previewKey.getState(state) ?? null;
}

const same = (a: TableResizePreview | null, b: TableResizePreview | null) =>
  a === b || (!!a && !!b && a.pos === b.pos && a.row === b.row && a.column === b.column);

/** Whether every cell of a row (or column) is a header cell. */
function header(table: Node, map: TableMap, axis: "row" | "column", index: number) {
  const across = axis === "row" ? map.width : map.height;
  for (let i = 0; i < across; i++) {
    const at = axis === "row" ? map.map[index * map.width + i]! : map.map[i * map.width + index]!;
    if (table.nodeAt(at)?.type.spec.tableRole !== "header_cell") return false;
  }
  return true;
}

/** A new cell, drawn: `data-table-preview` on it, and nothing in it to edit. */
function previewCell(doc: Document, tag: "td" | "th") {
  const el = doc.createElement(tag);
  el.setAttribute("data-table-preview", "");
  el.appendChild(doc.createElement("p")).appendChild(doc.createElement("br"));
  return el;
}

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
  const tag = (pos: number | undefined) => (pos !== undefined && table.nodeAt(pos)?.type.spec.tableRole === "header_cell" ? "th" : "td");
  const lastColumnHeader = header(table, map, "column", map.width - 1);

  let rowPos = start;
  table.forEach((row, _, r) => {
    if (r >= rows) {
      decorations.push(Decoration.node(rowPos, rowPos + row.nodeSize, hidden));
    } else {
      for (let c = columns; c < map.width; c++) {
        const at = map.map[r * map.width + c]!;
        const rect = map.findCell(at);
        // A cell merged across the edge starts before it, and stays.
        if (rect.left === c && rect.top === r) decorations.push(Decoration.node(start + at, start + at + table.nodeAt(at)!.nodeSize, hidden));
      }
      const kind = lastColumnHeader ? "td" : tag(map.map[r * map.width + columns - 1]);
      for (let i = 0; i < preview.column; i++) {
        decorations.push(
          Decoration.widget(rowPos + row.nodeSize - 1, (view) => previewCell(view.dom.ownerDocument, kind), {
            side: i + 1,
            key: `table-preview-cell-${kind}-${i}`,
            ignoreSelection: true,
          }),
        );
      }
    }
    rowPos += row.nodeSize;
  });

  if (preview.row > 0) {
    const lastRowHeader = header(table, map, "row", map.height - 1);
    const kinds = Array.from({ length: columns + Math.max(preview.column, 0) }, (_, c) =>
      lastRowHeader || c >= columns ? "td" : tag(map.map[(map.height - 1) * map.width + c]),
    );
    for (let i = 0; i < preview.row; i++) {
      decorations.push(
        Decoration.widget(
          start + table.content.size,
          (view) => {
            const doc = view.dom.ownerDocument;
            const tr = doc.createElement("tr");
            tr.setAttribute("data-table-preview", "");
            for (const kind of kinds) tr.appendChild(previewCell(doc, kind));
            return tr;
          },
          { side: i + 1, key: `table-preview-row-${kinds.join()}-${i}`, ignoreSelection: true },
        ),
      );
    }
  }
  return DecorationSet.create(state.doc, decorations);
}

/**
 * The resize being previewed: kept in plugin state, mapped through every change (another peer's edit
 * above the table moves it), drawn as decorations, and ended by a change to the table itself.
 */
export const previewPlugin = new Plugin<TableResizePreview | null>({
  key: previewKey,
  state: {
    init: () => null,
    apply(tr, value) {
      const meta = tr.getMeta(previewKey) as TableResizePreview | null | undefined;
      if (meta !== undefined) return meta;
      if (!value || !tr.docChanged) return value;
      const pos = tr.mapping.mapResult(value.pos, 1);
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
