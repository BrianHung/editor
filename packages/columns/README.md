# @editor-components/columns

Columns for `@editor-components/core`: blocks side by side. Drop a block beside another to make a row, and drag the gap between two columns to set their widths.

## Installation

```bash
npm i @editor-components/columns
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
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
| Backspace at the start of a column | Joins its first line to the end of the column before |

Dragging needs a handle that drags whole blocks, such as `useBlockHandle` from `@editor-components/block-handle/react`. While a block is dragged past another's side, that block has `data-column-drop="left"` or `"right"`, for a line down that side.

## Nodes

`column_list` is a row of two or more `column`s. A `column` holds blocks; its `width` is its share of the row, between 0 and 1, or `null` for an equal share. Columns don't nest. In HTML a row is `<div data-column-list>` and a column `<div data-column data-width="0.5">`, with the share in `--editor-column-width`.

For plain ProseMirror, the specs are exported as `columnList` and `column`, the keys as `columnKeys`, and the rest as `columnsPlugin()`.

## React

`@editor-components/columns/react` has `useColumnResize()`: the gap under the pointer, an `anchor` the size of the gap, and `handleProps` for a handle over it. Dragging the handle shares the row between the two columns and stores their widths when it ends. `@editor-components/react/content.css` lays out the columns from the `--editor-column-*` tokens. The registry's `column-controls` builds the handle on Base UI.

Commands: `insertColumns`, `wrapInColumns`, `placeBeside` and `setColumnWidths`.

## License

MIT.
