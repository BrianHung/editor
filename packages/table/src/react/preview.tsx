import { type TablePreviewPart, tablePreviewWidget } from "@editor-components/table";
import { type WidgetViewComponentProps, widget } from "@handlewithcare/react-prosemirror";
import { forwardRef } from "react";

/** What a new cell holds: nothing to edit, a line high. */
const empty = (
  <p>
    <br />
  </p>
);

/**
 * A previewed cell or row, as the element itself: react-prosemirror puts a plain DOM widget in a
 * `<span>`, which a row or a table can't hold.
 */
const Part = forwardRef<HTMLTableRowElement & HTMLTableCellElement, WidgetViewComponentProps>(function Part({ widget, getPos: _, ...props }, ref) {
  const part = widget.type.spec.part as TablePreviewPart;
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

/** A table's resize preview (`previewTableResize`) drawn by React, for an editor on `@editor-components/react`. `useTableControls` adds it. */
export const defineTablePreviewViews = () => tablePreviewWidget.of((pos, part, spec) => widget(pos, Part, { ...spec, part, ignoreSelection: true }));
