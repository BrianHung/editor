---
"@editor-components/columns": minor
---

First release. Blocks side by side: drop a block beside another to make a row, and drag the gap to set the widths (`columnWidthsOf`, `useColumnResize()` in `/react`). Its Markdown rules are in `/markdown`.

`defineColumns()` adds the `"columns-2"` to `"columns-5"` block types to core's `blockTypes`, for `/` menus.

A block dragged beside another is found with `posAtCoords`, measuring at most two blocks per move, and the line between blocks is hidden while a side drop shows. A resize draws its widths as it moves with `previewColumnWidths`, a decoration setting `--editor-column-preview-width` on the row's columns, and stores them as one change when it ends. A column is drawn by its spec's `toDOM` alone, in a plain `EditorView` and in `Editor.Root`: it has no node view or component of its own, which in `Editor.Root` react-prosemirror would wrap in an element of its own, out of the row's flex layout.

Breaking: `insertColumns(count)` and `wrapInColumns(count)` need their count.

`placeBeside` says no beside a block that holds the blocks it moves, so its dry run and its run agree.

The Markdown rule says which nodes it writes as containers (`containers`), so a container around them takes the longer fence.
