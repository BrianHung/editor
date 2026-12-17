import { deleteBackward, keymap, nodeSpecs, plugins, Prec, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { insertColumns, wrapInColumns } from "./commands";
import { columnBackspace, columnKeys } from "./keymap";
import { columnsPlugin } from "./plugin";
import { column, columnList } from "./schema";
import { columnsMarkdown } from "./markdown";

export {
  type ColumnSide,
  insertColumns,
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
export function columns() {
  return union(
    nodeSpecs.of({ column_list: columnList, column }),
    blockWidth({ type: "column_list" }),
    // Above the base keys, so arrows and Backspace at a column's edge come here first.
    Prec.high(union(plugins.of(columnsPlugin()), keymap.of(columnKeys), deleteBackward.handler(columnBackspace))),
    ...[2, 3, 4, 5].map((count) =>
      blockType.of({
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
    columns.markdown,
  );
}

/**
 * Columns have no Markdown, so a row is a container of containers, its fence longer than theirs:
 * `::::columns`, then `:::column{width="0.5"}`, its blocks and `:::` for each column, then `::::`.
 * A renderer without containers shows the columns' blocks one after another.
 */
columns.markdown = columnsMarkdown;
