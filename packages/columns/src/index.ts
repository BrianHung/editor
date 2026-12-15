import { Priority, defineKeymap, deleteBackward, defineNodes, definePlugin, union, withPriority } from "@editor-components/core";
import { blockTypes } from "@editor-components/extensions/block-types";
import { defineBlockWidth } from "@editor-components/extensions/block-width";
import { insertColumns, wrapInColumns } from "./commands";
import { columnBackspace, columnKeys } from "./keymap";
import { columnsPlugin } from "./plugin";
import { column, columnList } from "./schema";

export {
  type ColumnSide,
  columnWidthsOf,
  insertColumns,
  MIN_COLUMN_WIDTH,
  placeBeside,
  type PlaceBesideOptions,
  setColumnWidths,
  wrapInColumns,
} from "./commands";
export type { ColumnDrop } from "./drop";
export { type ColumnWidthsPreview, columnWidthsPreviewOf, previewColumnWidths } from "./plugin";

/**
 * Columns: `column_list`, a row of two or more `column`s of blocks, made by dropping a block past
 * another's side and laid out by `@editor-components/columns/styles.css`.
 */
export function defineColumns() {
  return union(
    defineNodes({ column_list: columnList, column }),
    defineBlockWidth({ type: "column_list" }),
    // Above the base keys, so arrows and Backspace at a column's edge come here first.
    withPriority(union(definePlugin(columnsPlugin()), defineKeymap(columnKeys), deleteBackward.handler(columnBackspace)), Priority.high),
    ...[2, 3, 4, 5].map((count) =>
      blockTypes.of({
        id: `columns-${count}`,
        title: `${count} columns`,
        description: `Create ${count} columns of blocks.`,
        group: "layout",
        keywords: ["columns", "layout", "side"],
        icon: count === 2 ? "columns2" : "columns3",
        node: "column_list",
        insert: insertColumns(count),
        turnInto: wrapInColumns(count),
      }),
    ),
  );
}
