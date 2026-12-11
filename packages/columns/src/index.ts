import { Priority, defineKeymap, deleteBackward, defineNodes, defineNodeViews, definePlugin, union, withPriority } from "@editor-components/core";
import { blockTypes } from "@editor-components/extensions/block-types";
import { defineBlockWidth } from "@editor-components/extensions/block-width";
import { insertColumns } from "./commands";
import { columnBackspace, columnKeys } from "./keymap";
import { columnsPlugin } from "./plugin";
import { column, columnList } from "./schema";
import { ColumnView } from "./view";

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

/**
 * Columns: `column_list`, a row of two or more `column`s, each holding blocks. A block dragged
 * by its handle and dropped past another block's side goes beside it in a row; a column left empty
 * goes, and a row left with one column gives way to its blocks. Arrows go through columns in
 * reading order, and Backspace at a column's start joins it to the column before.
 *
 * The nodes render as plain `<div>`s; `@editor-components/columns/styles.css` lays them out. For
 * the handle that resizes columns, add `useColumnResize` from `@editor-components/columns/react`.
 * On a page, a row can sit wider than the text column (`setBlockWidth("wide" | "full", pos)`).
 */
export function defineColumns() {
  return union(
    defineNodes({ column_list: columnList, column }),
    // A resize draws its widths on the column's style, which the view leaves alone.
    defineNodeViews({ column: (node, view) => new ColumnView(node, view) }),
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
      }),
    ),
  );
}
