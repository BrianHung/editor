import { Priority, defineBlockWidth, defineKeymap, defineNodes, definePlugin, union, withPriority } from "@editor-components/core";
import { columnKeys } from "./keymap";
import { columnsPlugin } from "./plugin";
import { column, columnList } from "./schema";

export {
  type ColumnSide,
  columnListDepth,
  columnWidths,
  insertColumns,
  MIN_COLUMN_WIDTH,
  placeBeside,
  setColumnWidths,
  wrapInColumns,
} from "./commands";
export { columnKeys } from "./keymap";
export { type ColumnDrop, columnDrop, columnsKey, columnsPlugin, findColumnDrop, previewColumnWidths } from "./plugin";
export { column, columnList } from "./schema";

/**
 * Columns: `column_list`, a row of two or more `column`s, each holding blocks. A block dragged
 * by its handle and dropped past another block's side goes beside it in a row; a column left empty
 * goes, and a row left with one column gives way to its blocks. Arrows go through columns in
 * reading order, and Backspace at a column's start joins it to the column before.
 *
 * The nodes render as plain `<div>`s; `@editor-components/react/content.css` lays them out. For
 * the handle that resizes columns, add `useColumnResize` from `@editor-components/columns/react`.
 * On a page, a row can sit wider than the text column (`setBlockWidth(pos, "wide" | "full")`).
 */
export function defineColumns() {
  return union(
    defineNodes({ column_list: columnList, column }),
    defineBlockWidth({ type: "column_list" }),
    // Above the base keys, so arrows and Backspace at a column's edge come here first.
    withPriority(union(definePlugin(columnsPlugin()), defineKeymap(columnKeys)), Priority.high),
  );
}
