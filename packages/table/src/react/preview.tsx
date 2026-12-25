import type { Extension } from "@editor-components/core";
import type { TablePreviewPart } from "@editor-components/table";
import { tablePreviewWidget } from "#internal";
import { type WidgetViewComponentProps, widget } from "@handlewithcare/react-prosemirror";
import { forwardRef } from "react";
import { table as baseTable, type TableOptions } from "@editor-components/table";

/** What a new cell holds: nothing to edit, a line high. */
const empty = (
  <p>
    <br />
  </p>
);

/** The part a widget's spec carries, from `previewViews`. */
function partOf(spec: unknown): TablePreviewPart | null {
  const part = typeof spec === "object" && spec !== null && "part" in spec ? spec.part : null;
  if (typeof part !== "object" || part === null) return null;
  if ("cell" in part && (part.cell === "td" || part.cell === "th")) return { cell: part.cell };
  if ("row" in part && Array.isArray(part.row)) return { row: part.row.map((tag) => (tag === "th" ? "th" : "td")) };
  return null;
}

/**
 * A previewed cell or row, as the element itself: react-prosemirror puts a plain DOM widget in a
 * `<span>`, which a row or a table can't hold.
 */
const Part = forwardRef<HTMLTableRowElement & HTMLTableCellElement, WidgetViewComponentProps>(function Part({ widget, getPos: _, ...props }, ref) {
  const part = partOf(widget.type.spec);
  if (!part) return null;
  if ("cell" in part) {
    const Cell = part.cell;
    return (
      <Cell ref={ref} {...props} data-table-preview="">
        {empty}
      </Cell>
    );
  }
  return (
    <tr ref={ref} {...props} data-table-preview="">
      {part.row.map((Cell, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a row's cells are its columns, in order.
        <Cell key={i} data-table-preview="">
          {empty}
        </Cell>
      ))}
    </tr>
  );
});

/** A table's resize preview (`table.previewResizeAt`) drawn by React, for an editor on `@editor-components/react`. */
export const previewViews = tablePreviewWidget.of((pos, part, spec) => widget(pos, Part, { ...spec, part, ignoreSelection: true }));

/** `table()` from the root entry, drawn with React (`table.views`). */
export function table(options: TableOptions = {}): Extension {
  return [baseTable(options), table.views];
}

/** A table's resize preview (`table.previewResizeAt`) drawn by React. `useTableControls` adds it too. */
table.views = previewViews;
