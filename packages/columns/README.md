# @editor-components/columns

Columns for `@editor-components/core` put blocks side by side. Drop a block beside another to make a row. Drag the gap between columns to set their widths.

## Installation

```bash
npm install @editor-components/columns
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { columns } from "@editor-components/columns";

const extension = union(basicSetup(), columns());
```

| Input | Result |
|---|---|
| Dragging a block by its handle past another block's right edge, or well past its left | The two blocks side by side |
| Dragging a block into the gap beside a column, or past the row's edge | A new column there |
| Moving a column's last block out | The column goes; a row left with one column gives way to its blocks |
| `columns.insert(count)` | A row of empty columns, the cursor in the first |

| Key | Result |
|---|---|
| Arrows at a column's first or last line | To the column before or after, in reading order |
| Backspace at the start of a column | Joins its first line to the end of the column before, when that column ends with a line that takes it as it is; otherwise selects the block the column ends with (a divider, a table, captioned code). A list item with items under it leaves its list first |
| Backspace at the start of a line after a row | Joins it to the end of the row's last column, the same way |

Dragging needs a handle that drags whole blocks, such as `useBlockHandle` from `@editor-components/block-handle/react`. While a block is dragged past another's side, that block has `data-column-drop="left"` or `"right"`, to draw a line down that side.

## Nodes

`column_list` is a row of two or more `column`s. A `column` holds blocks. Its `width` is its share of the row, from 0 to 1, or `null` for an equal share. Columns don't nest. In HTML a row is `<div data-node="column_list">` and a column is `<div data-node="column" data-width="0.5">`, with the share in `--editor-column-width`. A row can be wider than the text (`blockWidth.set("wide" | "full", pos?)` from `@editor-components/extensions/block-width`).

After each edit, the editor repairs rows. A row with one column becomes its blocks, a row inside a column is flattened, and widths are filled in to sum to 1. In a collaborative editor, only the peer that made the edit repairs. If two peers' edits leave a row broken, the next edit on either peer repairs it.

## React

`useColumnResize()` from `@editor-components/columns/react` gives the gap under the pointer, an `anchor` the size of the gap, and `handleProps` for a handle over it (`[data-slot=column-resize]`). While the handle is dragged, the widths show in `--editor-column-preview-width` (`columns.previewWidths`, a decoration). They are stored as one change when the drag ends. `@editor-components/columns/styles.css` lays out columns from both variables. The registry's `column-controls` builds the handle on Base UI.

Commands: `columns.insert(count)`, `columns.wrap(count)`, `columns.placeBeside({ from, to, target, side })` and `columns.setWidths(widths, pos?)` (the selection's row by default).

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `columns()` brings its Markdown rules (`columns.markdown`). A row is `::::columns`, holding a `:::column{width="0.5"}` with its blocks for each column.

## License

MIT.
