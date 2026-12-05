# @editor-components/table

Tables for `@editor-components/core`, on [prosemirror-tables](https://github.com/ProseMirror/prosemirror-tables).

## Installation

```bash
npm i @editor-components/table prosemirror-tables
```

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineTable, insertTable } from "@editor-components/table";

const extension = union(defineBasicExtension(), defineTable());

insertTable({ rows: 3, columns: 3 })(view.state, view.dispatch);
```

Cells hold text. Tab and Shift+Tab move between cells, and Tab in the last cell adds a row. The table's keys run before other extensions' Tab, wherever it comes in the union.

Commands: `insertTable`, `addTableRowAfter`, `addTableColumnAfter`, `deleteTableRow`, `deleteTableColumn`, `deleteTable`, and for a whole row or column `selectTableLine`, `tableLineAction` (insert before or after, duplicate, clear, delete, each one undo step) and `appendTableLine`. The nodes are `table`, `table_row` and `table_cell`.

## Controls

`@editor-components/table/react` has headless controls for the tables under the pointer: a grip on the hovered row and column, which selects the line and opens its menu, and "+" bars that add a row or column at the end.

```tsx
import { TableControls } from "@editor-components/table/react";

<Editor.Root extension={extension}>
  <Editor.Content />
  <TableControls.Root>
    <TableControls.Grip axis="row" />
    <TableControls.Grip axis="column" />
    <TableControls.Add axis="row" />
    <TableControls.Add axis="column" />
    <TableControls.Menu>
      <TableControls.MenuItem action="before">Insert before</TableControls.MenuItem>
      <TableControls.MenuItem action="after">Insert after</TableControls.MenuItem>
      <TableControls.MenuItem action="duplicate">Duplicate</TableControls.MenuItem>
      <TableControls.MenuItem action="clear">Clear contents</TableControls.MenuItem>
      <TableControls.MenuItem action="delete">Delete</TableControls.MenuItem>
    </TableControls.Menu>
  </TableControls.Root>
</Editor.Root>
```

The parts are unstyled: `[data-slot=table-grip]`, `[data-slot=table-add]` and `[data-slot=table-menu]`, with `data-axis` and `data-active`. Grips are centred on the table's edge; size them to set how far they stand out. Read the menu's axis with `useTableMenu()` to label items "Insert above" or "Insert left", or build your own controls from `useTableControls()`.

## License

MIT.
