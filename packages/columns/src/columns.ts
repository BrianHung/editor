import { deleteBackward, keymap, nodeSpecs, plugins, Prec, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { insertColumns, wrapInColumns, placeBeside, setColumnWidths } from "./commands";
import { columnBackspace, columnKeys } from "./keymap";
import { columnsCorrection, columnsPlugin, columnWidthsPreviewOf, previewColumnWidths } from "./plugin";
import { column, columnList } from "./schema";
import { columnsMarkdown } from "./markdown";

/**
 * Columns: `column_list`, a row of two or more `column`s of blocks, made by dropping a block past
 * another's side and laid out by `@editor-components/columns/styles.css`.
 */
export function columns() {
  return union(
    nodeSpecs.of({ column_list: columnList, column }),
    blockWidth({ type: "column_list" }),
    // Above the base keys, so arrows and Backspace at a column's edge come here first.
    Prec.high(union(plugins.of(columnsPlugin()), columnsCorrection, keymap.of(columnKeys), deleteBackward.handlers.of(columnBackspace))),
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

/**
 * A row of `count` empty columns, in place of an empty line or after the block the cursor is in,
 * with the cursor in the first: the `/` menu's "2 columns".
 */
columns.insert = insertColumns;

/**
 * Move the blocks from `from` to `to` beside the block at `target`, on its `side`: the two become
 * a row of columns. When `target` is a column, the blocks become a new column beside it. A column
 * the blocks leave empty goes, and a row left with one column is unwrapped.
 */
columns.placeBeside = placeBeside;

/**
 * Set the shares of the columns of the row at `pos`, the selection's by default, in order; they are
 * scaled to sum to 1. Fails when they are those already, or when one isn't a positive number that
 * scales to at least `MIN_COLUMN_WIDTH`.
 */
columns.setWidths = setColumnWidths;

/**
 * The blocks the selection is in, as the first of `count` columns, the others empty: "Turn into
 * 2 columns". Not inside columns.
 */
columns.wrap = wrapInColumns;

/** The shares drawn on a row in place of its own, if any. */
columns.widthsPreviewOf = columnWidthsPreviewOf;

/**
 * Draw `widths` on the columns of the row at `pos`, the selection's by default, without changing the
 * document, as a resize does while it moves; null draws the row's own again. The next change to the
 * document ends it. Asking for what is already drawn dispatches nothing.
 */
columns.previewWidths = previewColumnWidths;
