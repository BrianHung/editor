# @editor-components/table

Tables for `@editor-components/core`, on [prosemirror-tables](https://github.com/ProseMirror/prosemirror-tables) and its own document model.

## Installation

```bash
npm install @editor-components/table
```

The `/react` entry also needs `@base-ui/react`, a peer, so an app that already uses Base UI keeps one copy.

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineTable, insertTable } from "@editor-components/table";

const extension = union(defineBasicExtension(), defineTable());

insertTable({ rows: 3, columns: 3, headerRow: true })(view.state, view.dispatch);
```

The nodes are prosemirror-tables' own: `table`, `table_row`, `table_cell` and `table_header`, written as `<table>`, `<tr>`, `<td>` and `<th>`. Cells hold text. Its commands work as they are: `addRowAfter`, `deleteColumn`, `mergeCells`, `splitCell`, `toggleHeaderRow`, `toggleHeaderColumn`, `toggleHeaderCell` and the rest, and its `CellSelection` selects cells.

| Key | Action |
|---|---|
| Tab, Shift+Tab | Next or previous cell; Tab in the last cell adds a row |
| ↓ in the last row, → at the end of the last cell | Leave the table, for a new paragraph when nothing follows it |

The table's keys run before other extensions' Tab, wherever it comes in the union.

A cell holds inline content. Blocks pasted into one (paragraphs, a heading, a list) join its text a line each, with line breaks, rather than splitting the table; a table pasted in fills the cells, as prosemirror-tables pastes it.

## Headers

A header row is a first row of `table_header` cells, and a header column a first column of them. `toggleTableHeader(tablePos, "row" | "column")` turns one on or off for the table at a position: the line's cells become `table_header` cells, or `table_cell`s again, and a header column's corner cell stays a header when the header row goes.

A header row stays first. `insertTableLine` inserts nothing before it, and `moveTableLine` moves nothing above it and doesn't move it. A row added below it is a body row.

While a long table scrolls, its header row stays at the top of the box it scrolls in, or of the window when that box is partly out of view. `defineTable({ stickyHeader: false })` turns this off.

## Rows and columns

These act on a table by its position, as a table's controls do:

| Command | What it does |
|---|---|
| `selectTableLine(tablePos, { axis, index })` | Selects a whole row or column |
| `insertTableLine(tablePos, line, "before" \| "after")` | Inserts an empty row or column beside the line, as one undo step |
| `duplicateTableLine(tablePos, line)` | Copies the line in after itself, as one undo step. A line covers the whole span of every merged cell in it, so a duplicate goes after them rather than into one |
| `clearTableLine(tablePos, line)`, `deleteTableLine(tablePos, line)` | Empties the line's cells, or deletes it (never the only row or column), as one undo step |
| `appendTableLine(tablePos, axis)` | Adds a row at the bottom or a column at the right |
| `moveTableLine(tablePos, line, to)` | Moves a row or column so it is at `to`, selected, as one undo step. A line a merged cell spans moves with the lines it spans, and goes past the lines merged with the one at `to`. The lines are deleted and inserted again, so another peer typing in the table keeps the typing, except in the moved lines. A row or column another peer adds at the same moment isn't lined up with the moved lines: the table stays valid and the same for both, its new cells where the peer put them, as with prosemirror-tables' own `addColumn`. A comment on the moved lines is orphaned |
| `resizeTable(tablePos, { row, column })` | Adds lines at the end, or removes empty ones from it, as one undo step |
| `previewTableResize(tablePos, { row, column } \| null)` | Shows what `resizeTable` would do, in this editor only, without changing the document; `null` stops |
| `toggleTableHeader(tablePos, axis)` | Turns the header row or column on or off |
| `exitTable` | Leaves the table the cursor is in |

The preview counts only the empty lines that can go. The rows and cells it adds are widgets with `data-table-preview`; the ones it removes stay in the document, hidden.

## Width and scrolling

Each table is drawn in a scroll area, `<div data-node="table">`, which scrolls sideways when the table is wider than it. Columns are `--editor-table-column-width` wide until one is dragged by its right border, with prosemirror-tables' column resizing; the width is kept in its cells' `colwidth`. `defineTable({ resizable: false })` turns dragging off, and `minColumnWidth` (default 32) is the narrowest a dragged column gets.

The cells, their borders, header cells and the column resize handle are prosemirror-tables' own, so `@editor-components/react/base.css` draws them, and a table made with prosemirror-tables directly is drawn without this package. `@editor-components/table/styles.css` adds what this package's behavior draws: the scroll area, a page's breakout, the sticky header row and a resize being previewed. Both read these tokens:

| Token | Default | What it is |
|---|---|---|
| `--editor-table-width` | `100%` | The table's width; never narrower than its columns. `0px` makes it as wide as its columns. |
| `--editor-table-column-width` | `100px` | A column's width until it is dragged. |
| `--editor-table-cell-padding` | `0.25rem 0.5rem` | A cell's padding. |
| `--editor-table-header-background`, `-foreground`, `-font-weight` | a light fill, `inherit`, `600` | Header cells. Keep the background opaque: rows pass under a header row that stays in view. |
| `--editor-table-header-stuck-shadow` | a 1px rule | Under the header row while it stays in view. |
| `--editor-table-sticky-top` | `0px` | How far below the top of the scrolling box a header row stays: room for a bar of your own. |
| `--editor-table-resize-width`, `-color` | `2px`, accent | The line on a column's border while it can be dragged. |
| `--editor-table-scrollbar-color` | `auto` | The scroll area's `scrollbar-color`. |
| `--editor-table-breakout-start`, `-end` | `content-start`, `content-end` | On a page, the grid lines the scroll area spans. |
| `--editor-table-breakout-inset-start`, `-end` | `0px` | The scroll area's padding at each end. |

To let tables reach the page's edges with the first column still under the text, give the scroll area the page's full width and pad it by the page's inset, on `[data-node=table]` and the block around it:

```css
.my-page :is([data-node=table], :has(> [data-node=table])) {
  --editor-table-breakout-start: full-start;
  --editor-table-breakout-end: full-end;
  --editor-table-breakout-inset-start: var(--editor-page-inset);
  --editor-table-breakout-inset-end: var(--editor-page-inset);
}
```

## Controls

`@editor-components/table/react` has headless controls for the table under the pointer: a grip on the hovered row and column, which selects the line and opens its menu or, dragged, moves it, and "+" bars that add a row or column at the end.

```tsx
import { TableControls, useTableControls } from "@editor-components/table/react";

function Controls() {
  const controls = useTableControls();
  return (
    <TableControls.Root value={controls}>
      <TableControls.Grip axis="row" />
      <TableControls.Grip axis="column" />
      <TableControls.Add axis="row" />
      <TableControls.Add axis="column" />
      <TableControls.Corner />
      <TableControls.Drop />
    </TableControls.Root>
  );
}
```

The parts are unstyled: `[data-slot=table-grip]` with `data-axis`, `data-active` while its menu is open and `data-dragging` while it's dragged; `[data-slot=table-add]` with `data-axis`, `data-near` and `data-dragging`; and `[data-slot=table-corner]`, which adds rows and columns at once when dragged. Dragging a bar or the corner out shows the lines it adds as it goes, and back in hides the empty ones it removes. Until the release this is a preview in this editor only, so other people editing the document see nothing; the release makes the change in one transaction and one undo step. Place each part at `tableAnchor(controls.hovered, part, axis, controls.dragging)` in a popover of your own, and hide it while that is `null`. The grips are named "Row 2 options" and "Column 1 options", and the bars "Add a row" and "Add a column"; for other words, wrap them in `<TableControlsLabels.Provider value={{ grip, addRow, addColumn }}>`.

Dragging a grip along the table moves its row or column, as in Notion: `controls.moving` says which line, where it would land (`to`) and the edge between lines it lands on (`anchor`), where `[data-slot=table-drop]` goes; the release moves it with `moveTableLine`, in one undo step, and Escape leaves it. Nothing moves above a header row or column. A press that doesn't move is still a click, which opens the menu.

The menu is yours to draw. Give `controls.menuOpen` and `controls.setMenuOpen` to a menu as its `open` and `onOpenChange`, and anchor it to `controls.menu.anchor`. `controls.header` says whether the table has a header row and a header column, for two switches that call `controls.toggleHeader(axis)`. Give each item a command of the root's for the menu's line (`duplicateTableLine`, `deleteTableLine`, or `(pos, line) => insertTableLine(pos, line, "before")`): show it where `controls.can(command)` is true, and call `controls.run(command)`; an insert selects the new line. The registry's `table-controls` does this with Base UI.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), add `defineTableMarkdown()` from `@editor-components/table/markdown`: a table is GitHub's table, its first row the header, with `<br>` for a line break in a cell and `\|` for every `|` in a cell's Markdown: in text, code, a link's address, an equation and a mention's or image's attributes. markdown-it reads each back as it was. Code that holds a `\|` itself is written `\\|`, which markdown-it and GitHub both read back as `\|`. Merged cells, column widths, a header column and alignment are lost, and a first row of plain cells becomes the header.

## License

MIT.
