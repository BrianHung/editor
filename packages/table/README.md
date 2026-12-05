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

Commands: `insertTable`, `addTableRowAfter`, `addTableColumnAfter`, `deleteTableRow`, `deleteTableColumn`, `deleteTable`. The nodes are `table`, `table_row` and `table_cell`.

## License

MIT.
