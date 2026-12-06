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

Cells hold text. Tab and Shift+Tab move between cells, and Tab in the last cell adds a row. The table's keys run before other extensions' Tab, wherever it comes in the union. Rows allow no gap cursor between their cells.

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

The parts are unstyled buttons: `[data-slot=table-grip]` with `data-axis` and `data-active` while its menu is open, `[data-slot=table-add]` with `data-axis`, `data-near` and `data-dragging`, and `[data-slot=table-corner]`, which adds rows and columns at once when dragged. Position each at `tableAnchor(controls.hovered, part, axis)`, in a popover of your own (the registry's `table-controls` puts them in Base UI's `Popover`, in `PortalContainer`). Grips are centred on the table's edge; size them to set how far they stand out. They do nothing in an editor that can't be edited.

The menu is yours to draw: while `controls.menu` is set, show a menu anchored to its `anchor` (the grip), with items that call `controls.act("before" | "after" | "duplicate" | "clear" | "delete")`. `menu.line.axis` says whether to label them "Insert above" or "Insert left", and `menu.count` whether the line is the table's only one, which can't be deleted. The registry's `table-controls` does this with a Base UI `Menu`.

## License

MIT.
