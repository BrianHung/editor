---
"@editor-components/columns": minor
---

First release. Blocks side by side: drop a block beside another to make a row, and drag the gap to set the widths (`columnWidthsOf`, `useColumnResize()` in `/react`). Its Markdown rules are in `/markdown`.

`defineColumns()` adds the `"columns-2"` to `"columns-5"` block types to the `blockTypes` facet (`@editor-components/extensions/block-types`), for `/` menus.

A block dragged beside another is found with `posAtCoords`, measuring at most two blocks per move, and the line between blocks is hidden while a side drop shows. A resize draws its widths as it moves with `previewColumnWidths`, a decoration setting `--editor-column-preview-width` on the row's columns, and stores them as one change when it ends. A column is drawn by its spec's `toDOM` alone, in a plain `EditorView` and in `Editor.Root`: it has no node view or component of its own, which in `Editor.Root` react-prosemirror would wrap in an element of its own, out of the row's flex layout.

Breaking: `insertColumns(count)` and `wrapInColumns(count)` need their count.

`placeBeside` says no beside a block that holds the blocks it moves, so its dry run and its run agree.

The Markdown rule says which nodes it writes as containers (`containers`), so a container around them takes the longer fence.

`placeBeside` says no beside a block whose parent can't hold a row in its place, such as a captioned code block in its figure, where it used to split the figure.

A column resize previews at most once a frame, as prosemirror-tables' `columnResizing` draws only on moves, and `previewColumnWidths` dispatches nothing for widths already drawn. A cancelled resize (`pointercancel`, or the handle losing its capture) draws the row's own widths again and stores nothing, and one released where it started stores nothing, so it leaves no undo step.

Breaking: `setColumnWidths` fails when the columns have those shares already.

A resize's end clears its preview itself, so a release at widths that round to the row's own leaves no preview drawn.
