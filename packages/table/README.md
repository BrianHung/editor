# @editor-components/table

Tables for `@editor-components/core`, built on [prosemirror-tables](https://github.com/ProseMirror/prosemirror-tables) and its document model.

## Installation

```bash
npm install @editor-components/table
```

The `/react` entry also needs `@editor-components/react`.

## Usage

```ts
import { basicSetup } from "@editor-components/basic";
import { table } from "@editor-components/table";
import { table as drawnTable } from "@editor-components/table/react";

const extension = [basicSetup(), drawnTable()];

table.insert({ rows: 3, columns: 3, headerRow: true })(view.state, view.dispatch);
```

The root `table()` is the schema, keys, plugins and commands. `table()` from `/react` adds its views
(`table.views`): React draws each table (`TableView`) and its rows (`TableRowView`), with the
columns' widths, the header row kept in view, and what a resize previews.

The nodes are prosemirror-tables': `table`, `table_row`, `table_cell` and `table_header`, written as `<table>`, `<tr>`, `<td>` and `<th>`. Cells hold text. Its commands work unchanged, such as `addRowAfter`, `deleteColumn`, `mergeCells`, `splitCell` and `toggleHeaderRow`. Its `CellSelection` selects cells.

| Key | Action |
|---|---|
| Tab, Shift+Tab | Next or previous cell; Tab in the last cell adds a row |
| ↓ in the last row, → at the end of the last cell | Leave the table, for a new paragraph when nothing follows it |

The table's keys run before other extensions' Tab, wherever the table is in the extensions array.

A cell holds inline content. Blocks pasted into a cell become lines of its text, separated by line breaks. A pasted table fills the cells, as in prosemirror-tables.

## Headers

A header row is a first row of `table_header` cells; a header column is a first column of them. `table.toggleHeaderAt(tablePos, "row" | "column")` turns one on or off. The corner cell stays a header while either header remains.

A header row stays first. `table.insertLineAt` inserts nothing before it, and `table.moveLineAt` neither moves it nor moves anything above it. A row added below it is a body row.

When a long table scrolls, its header row sticks to the top of its scroll container, or of the window. `table({ stickyHeader: false })` turns this off.

## Rows and columns

These commands take the table's position:

| Command | What it does |
|---|---|
| `table.selectLineAt(tablePos, { axis, index })` | Selects a whole row or column |
| `table.insertLineAt(tablePos, line, "before" \| "after")` | Inserts an empty row or column beside the line, as one undo step |
| `table.duplicateLineAt(tablePos, line)` | Copies the line in after itself, as one undo step. A line covers the whole span of every merged cell in it, so a duplicate goes after them rather than into one |
| `table.clearLineAt(tablePos, line)`, `table.removeLineAt(tablePos, line)` | Empties the line's cells, or deletes it (never the only row or column), as one undo step |
| `table.appendLineAt(tablePos, axis)` | Adds a row at the bottom or a column at the right |
| `table.moveLineAt(tablePos, line, to)` | Moves a row or column so it is at `to`, selected, as one undo step. A line a merged cell spans moves with the lines it spans, and goes past the lines merged with the one at `to`. The lines are deleted and inserted again, so another peer typing in the table keeps the typing, except in the moved lines. A row or column another peer adds at the same moment isn't lined up with the moved lines: the table stays valid and the same for both, its new cells where the peer put them, as with prosemirror-tables' own `addColumn`. A comment on the moved lines is orphaned |
| `table.resizeAt(tablePos, { row, column })` | Adds lines at the end, or removes empty ones from it, as one undo step |
| `table.previewResizeAt(tablePos, { row, column } \| null)` | Shows what `table.resizeAt` would do, in this editor only, without changing the document; `null` stops |
| `table.toggleHeaderAt(tablePos, axis)` | Turns the header row or column on or off |
| `table.exit` | Leaves the table the cursor is in |

The preview removes only empty lines. The table's view draws the rows and cells it adds, `[data-table-preview]`, outside the document. Ones it removes stay in the document, hidden.

## Width and scrolling

Each table sits in a scroll area, `<div data-node="table">`, which scrolls sideways when needed. Its parts are named: selected cells have `data-cell-selected` (and `data-selection-edge`), a column border's handle is `[data-slot=column-resize-handle]`, and the editor has `data-column-resizing` while the pointer is on one. Columns are 100px wide (the registry's `editor.css`) until someone drags a column border; the width is stored in `colwidth`. `table({ resizable: false })` turns dragging off. `minColumnWidth` (default 32) is the narrowest a drag allows.

The package ships no stylesheet. The registry's `editor.css`, which you own, draws the cells, borders, resize handle, scroll area, page breakout, sticky header and resize preview: cells have a `--border` border, and header cells a `--muted` fill. `--editor-table-sticky-top` (default `0px`) is how far below the top of the scrolling box a header row stays: room for a bar of your own.

To let tables reach the page's edges while the first column stays aligned with the text, give the scroll area the full width and pad it by the page's inset:

```css
.my-page > :is([data-node=table], :has(> [data-node=table])) {
  grid-column: full-start / full-end;
}
.my-page > [data-node=table],
.my-page > * > [data-node=table] {
  padding-inline: var(--editor-page-inset);
}
```

## Controls

`@editor-components/table/react` has unstyled controls for the table under the pointer. A grip on the hovered row and column selects the line and opens its menu, or moves it when dragged. "+" bars add a row or column at the end.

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

The parts:

- `[data-slot=table-grip]`, with `data-axis`, `data-active` while its menu is open, and `data-dragging`.
- `[data-slot=table-add]`, with `data-axis`, `data-near` and `data-dragging`.
- `[data-slot=table-corner]`, which adds rows and columns at once when dragged.

Dragging a bar or the corner previews the lines it adds or removes, locally. Release applies the change in one undo step. Place each part at `tableAnchor(controls.hovered, part, axis, controls.dragging)` in your own popover, and hide it while that is `null`. Labels such as "Row 2 options" and "Add a row" are phrases, translated with core's `phrases` facet.

Dragging a grip along the table moves its row or column. `controls.moving` gives the line, where it would land (`to`), and the edge it lands on (`anchor`), where `[data-slot=table-drop]` goes. Release moves it with `table.moveLineAt` in one undo step; Escape cancels. Nothing moves above a header row or column. A press without movement is a click and opens the menu.

You draw the menu. Pass `controls.menuOpen` and `controls.setMenuOpen` as its `open` and `onOpenChange`, and anchor it to `controls.menu.anchor`. `controls.header` says whether the table has a header row and column, for switches that call `controls.toggleHeader(axis)`. Give each item a line command, such as `table.duplicateLineAt`, `table.removeLineAt` or `(pos, line) => table.insertLineAt(pos, line, "before")`. Pass a list of `{ name, label, command }` to `controls.lineItems(items)` and draw what `useMenuItems` gives back: each item is offered only where it applies, and running it acts on the menu's line, closes the menu and gives the text its focus back. An insert selects the new line. The registry's `table-controls` component does this with Base UI.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `table()` brings its Markdown rules (`table.markdown`). A table is a GitHub-flavored Markdown table, first row as header. A line break in a cell is `<br>`, and every `|` in a cell is escaped as `\|`; both read back unchanged. Merged cells, column widths, header columns and alignment are lost.

## License

MIT.
