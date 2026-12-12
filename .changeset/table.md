---
"@editor-components/table": minor
---

First release. Tables on prosemirror-tables, with controls for React: `useTableControls()` and `TableControls` parts for the row and column grips, a menu of line actions (`actOnTableLine`), dragging a grip to move a line (`moveTableLine`) and the `+` bars that preview new rows and columns before they are added. Markdown rules in `/markdown`.

Breaking: removed `defineTablePreviewViews` from `/react`; `useTableControls()` adds the preview views itself.

`defineTable()` adds the `"table"` block type to the `blockTypes` facet (`@editor-components/extensions/block-types`), so a `/` menu offers a 3×3 table wherever the extension is.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `exitTable` is now `Command` values, so write `exitTable(state, dispatch)` and bind `exitTable` in a keymap, not `exitTable()`.

Breaking: `insertTable({ rows, columns, headerRow? })` needs `rows` and `columns`.

Asked without `dispatch`, `actOnTableLine`, `toggleTableHeader` and `resizeTable` only answer, building no state.

Markdown writes each cell in place, a `|` escaped and a line break as `<br>`.
- Row and column actions, `resizeTable` and the resize preview build no state: `actOnTableLine` runs prosemirror-tables' `addRow`, `addColumn`, `removeRow` and `removeColumn` on one transaction with the line selected, a resize counts empty lines from the `TableMap`, and `toggleTableHeader` sets the first line's cells itself. Deleting a line whose merged cells span the whole table now answers false when asked, as it did when run.
An editor in an iframe keeps one `<col>` per column: its `<col>`s are found by name, not by `instanceof`, which is false for an element of another window, so each update no longer adds more.

The table's view is made in its editor's document always: prosemirror-tables' column resizing passes the view, and the table's node view takes the document with no fallback to the page's.

Breaking: `tableResizePreviewOf` is no longer exported; the resize handles read it.

`toggleHeader` from `useTableControls` acts on the open menu's table, or else the hovered one; it used to act on the last table whose menu had been open.

Breaking: `OpenTableMenu` has no `pos`: nothing read it, and the menu acts on its table wherever edits have moved it.

Markdown: a cell merged down (`rowspan`) leaves its place empty in the rows it covers, as one merged across does, so the cells after it stay in their columns; the rows are laid out by prosemirror-tables' `TableMap`.

Duplicating a row or column under a merged cell copies each of the line's own cells into its own column, leaving the merged cell's place empty, rather than shifting the copies over. Markdown finds where each cell starts in one pass.
