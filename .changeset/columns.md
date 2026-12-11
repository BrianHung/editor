---
"@editor-components/columns": minor
---

First release. Blocks side by side: drop a block beside another to make a row, and drag the gap to set the widths (`columnWidthsOf`, `useColumnResize()` in `/react`). Its Markdown rules are in `/markdown`.

`defineColumns()` adds the `"columns-2"` to `"columns-5"` block types to core's `blockTypes`, for `/` menus.

A block dragged beside another is found with `posAtCoords`, measuring at most two blocks per move, and the line between blocks is hidden while a side drop shows. A resize draws its widths in the DOM as it moves and stores them as one change when it ends.

Breaking: `insertColumns(count)` and `wrapInColumns(count)` need their count. `previewColumnWidths` is gone: a resize no longer goes through the editor's state until it ends.
