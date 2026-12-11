---
"@editor-components/columns": minor
---

First release. Blocks side by side: drop a block beside another to make a row, and drag the gap to set the widths (`columnWidthsOf`, `useColumnResize()` in `/react`). Its Markdown rules are in `/markdown`.

`defineColumns()` adds the `"columns-2"` to `"columns-5"` block types to core's `blockTypes`, for `/` menus.

Breaking: `insertColumns(count)` and `wrapInColumns(count)` need their count.
