# @editor-components/table

Tables for `@editor-components/core`, on [prosemirror-tables](https://github.com/ProseMirror/prosemirror-tables).

## Installation

```bash
npm i @editor-components/table
```

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineTable, insertTable } from "@editor-components/table";

const extension = union(defineBasicExtension(), defineTable());

insertTable({ rows: 3, columns: 3 })(view.state, view.dispatch);
```

Cells hold text. Tab and Shift+Tab move between cells, and Tab in the last cell adds a row. ↓ in the last row and → at the end of the last cell leave the table for the block after it, or a new paragraph when the table ends the page; `exitTable()` does the same from anywhere in a table. The table's keys run before other extensions' Tab, wherever it comes in the union. Rows allow no gap cursor between their cells.

## Width and scrolling

Each table is drawn in a scroll area, `<div data-table>`, which scrolls sideways when the table is wider than it. Columns are `--editor-table-column-width` wide until one is dragged by its right border (prosemirror-tables' column resizing); the width is kept in its cells' `colwidth`. `defineTable({ resizable: false })` turns dragging off, and `minColumnWidth` (default 32) is the narrowest a dragged column gets.

`@editor-components/react/content.css` styles them with tokens:

| Token                                   | Default         | What it is                                                     |
| --------------------------------------- | --------------- | -------------------------------------------------------------- |
| `--editor-table-width`                  | `100%`          | The table's width; it is never narrower than its columns. `0px` makes it as wide as its columns. |
| `--editor-table-column-width`           | `100px`         | A column's width until it is dragged.                          |
| `--editor-table-cell-padding`           | `0.25rem 0.5rem`| A cell's padding.                                              |
| `--editor-table-resize-width`, `-color` | `2px`, accent   | The line on a column's border while it can be dragged.         |
| `--editor-table-scrollbar-color`        | `auto`          | The scroll area's `scrollbar-color`.                           |
| `--editor-table-breakout-start`, `-end` | `content-start`, `content-end` | On a page (`@editor-components/page`), the grid lines the scroll area spans. |
| `--editor-table-breakout-inset-start`, `-end` | `0px`     | The scroll area's padding at each end.                         |

To let tables reach the page's edges, with the first column still under the text, give the scroll area the page's full width and pad it by the page's inset. Set them on `[data-table]` and the block around it (a React editor wraps a node view in an element of its own), where the page's inset is known:

```css
.my-page :is([data-table], :has(> [data-table])) {
  --editor-table-breakout-start: full-start;
  --editor-table-breakout-end: full-end;
  --editor-table-breakout-inset-start: var(--editor-page-inset);
  --editor-table-breakout-inset-end: var(--editor-page-inset);
}
```

Commands: `insertTable`, `addTableRowAfter`, `addTableColumnAfter`, `deleteTableRow`, `deleteTableColumn`, `deleteTable`, and for a whole row or column `selectTableLine`, `tableLineAction` (insert before or after, duplicate, clear, delete, each one undo step) and `appendTableLine`. The nodes are `table`, `table_row` and `table_cell`.

## Controls

`@editor-components/table/react` has headless controls for the table under the pointer: a grip on the hovered row and column, which selects the line and opens its menu, and "+" bars that add a row or column at the end.

```tsx
import { TableControls, useTableControls } from "@editor-components/table/react";

function Controls() {
  const controls = useTableControls();
  return (
    <TableControls.Root controls={controls}>
      <TableControls.Grip axis="row" />
      <TableControls.Grip axis="column" />
      <TableControls.Add axis="row" />
      <TableControls.Add axis="column" />
    </TableControls.Root>
  );
}
```

The parts are unstyled buttons: `[data-slot=table-grip]` with `data-axis` and `data-active` while its menu is open, `[data-slot=table-add]` with `data-axis`, `data-near` and `data-dragging`, and `[data-slot=table-corner]`, which adds rows and columns at once when dragged. Position each at `tableAnchor(controls.hovered, part, axis, controls.dragging)`, and hide it while that is `null` (its edge is scrolled out of the table's scroll area; a bar or corner being dragged keeps its place), in a popover of your own (the registry's `table-controls` puts them in Base UI's `Popover`, in `PortalContainerProvider`). Grips are centred on the table's edge; size them to set how far they stand out. They do nothing in an editor that can't be edited.

The menu is yours to draw: give `controls.menuOpen` and `controls.setMenuOpen` to a menu as its `open` and `onOpenChange`, anchor it to `controls.menu.anchor` (the grip), and give it items that call `controls.act("before" | "after" | "duplicate" | "clear" | "delete")`. `menu.line.axis` says whether to label them "Insert above" or "Insert left", and `menu.count` whether the line is the table's only one, which can't be deleted. The registry's `table-controls` does this with a Base UI `Menu`.

## License

MIT.
