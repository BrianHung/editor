# @editor-components/columns

Columns for `@editor-components/core`: blocks side by side. Drop a block beside another to make a row, and drag the gap between two columns to set their widths.

## Installation

```bash
npm i -E @editor-components/columns@alpha
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineColumns } from "@editor-components/columns";

const extension = union(defineBasicExtension(), defineColumns());
```

| Input | Result |
|---|---|
| Dragging a block by its handle past another block's right edge, or well past its left | The two blocks side by side |
| Dragging a block into the gap beside a column, or past the row's edge | A new column there |
| Moving a column's last block out | The column goes; a row left with one column gives way to its blocks |
| `insertColumns(count)` | A row of empty columns, the cursor in the first |

| Key | Result |
|---|---|
| Arrows at a column's first or last line | To the column before or after, in reading order |
| Backspace at the start of a column | Joins its first line to the end of the column before, when that column ends with a line that takes it as it is; otherwise selects the block the column ends with (a divider, a table, captioned code). A list item with items under it leaves its list first |
| Backspace at the start of a line after a row | Joins it to the end of the row's last column, the same way |

Dragging needs a handle that drags whole blocks, such as `useBlockHandle` from `@editor-components/block-handle/react`. While a block is dragged past another's side, that block has `data-column-drop="left"` or `"right"`, for a line down that side, and the line between blocks is hidden. The block under the pointer comes from `posAtCoords`, and at most two blocks are measured per move.

## Nodes

`column_list` is a row of two or more `column`s. A `column` holds blocks; its `width` is its share of the row, between 0 and 1, or `null` for an equal share. Columns don't nest. In HTML a row is `<div data-node="column_list">` and a column `<div data-node="column" data-width="0.5">`, with the share in `--editor-column-width`. On a page, a row can sit wider than the text column (`setBlockWidth("wide" | "full", pos)` from `@editor-components/extensions/block-width`).

After an edit, the editor keeps rows whole: a row left with one column gives way to its blocks, a row inside a column is flattened into it, and a row's widths are filled in to sum to 1. In a collaborative editor only the peer that made an edit does this. When two peers' edits meet and leave a row to repair (each deleted a different column, say), the next edit made on either peer repairs it, once.

## React

`@editor-components/columns/react` has `useColumnResize()`: the gap under the pointer, an `anchor` the size of the gap, and `handleProps` for a handle over it (`[data-slot=column-resize]`). Dragging the handle shares the row between the two columns: the widths are drawn on the columns' `--editor-column-preview-width` as it moves (`previewColumnWidths`, a decoration, so the document is left alone), and stored as one change when it ends. `@editor-components/columns/styles.css` lays out the columns from the `--editor-column-*` tokens. The registry's `column-controls` builds the handle on Base UI.

Commands: `insertColumns(count)`, `wrapInColumns(count)`, `placeBeside({ from, to, target, side })` and `setColumnWidths(widths, pos)`. `columnWidthsOf(row)` reads a row's shares.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), add `defineColumnsMarkdown()` from `@editor-components/columns/markdown`: a row of columns is a container of containers: `::::columns`, then `:::column{width="0.5"}` and its blocks for each column.

## License

MIT.
