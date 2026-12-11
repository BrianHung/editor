---
"@editor-components/table": minor
---

First release. Tables on prosemirror-tables, with controls for React: `useTableControls()` and `TableControls` parts for the row and column grips, a menu of line actions (`actOnTableLine`), dragging a grip to move a line (`moveTableLine`) and the `+` bars that preview new rows and columns before they are added. Markdown rules in `/markdown`.

Breaking: removed `defineTablePreviewViews` from `/react`; `useTableControls()` adds the preview views itself.

`defineTable()` adds the `"table"` block type to core's `blockTypes`, so a `/` menu offers a 3×3 table wherever the extension is.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `exitTable` is now `Command` values, so write `exitTable(state, dispatch)` and bind `exitTable` in a keymap, not `exitTable()`.

Breaking: `insertTable({ rows, columns, headerRow? })` needs `rows` and `columns`.

Asked without `dispatch`, `actOnTableLine`, `toggleTableHeader` and `resizeTable` only answer, building no state.

Markdown writes each cell in place, a `|` escaped and a line break as `<br>`.
