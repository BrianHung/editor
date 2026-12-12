---
"@editor-components/table": patch
"@editor-components/block-selection": patch
"@editor-components/columns": patch
"@editor-components/find": patch
"@editor-components/review": patch
"@editor-components/comments": patch
---

Table: a row's or column's grip takes the cell covering each end of the line, so a column under a rowspan no longer clears or deletes the next column, and a row whose last column a rowspan covers no longer throws. A line under a merged cell takes in its whole span, as prosemirror-tables' `rowSelection` and `colSelection` do.

Table controls: the hovered column and the column a grip is dropped on are the table's columns, measured on the grid `TableMap` lays out, so a merged cell in the first row doesn't shift them.

Table Markdown: a `|` in a cell's code, link address or equation is escaped, so the cells after it are kept.

Block selection: ↑ and Shift-↑ from an item's child select the item, its title and children, not the title alone, as `blockRangeOf` reads a title; Delete then deletes what shows as selected. Delete over selected blocks deletes those blocks alone, so an item's title selected by itself (`BlockSelection.create`) goes without the blocks under it.

Columns: `wrapInColumns` fails over blocks holding a row, as columns never nest. Backspace at the start of a column's first list item with items under it leaves it to the list, which takes the item out with them, rather than leaving an empty bullet.

Find: text a suggestion deletes isn't matched, so Replace in the suggest mode moves on rather than suggesting the same replacement again.

Review: accepting a reviewed block (`acceptChange`, `acceptAllChanges`) is undoable, and goes through in any mode. An accept moves only the review's base, so no step is made: the document isn't marked changed and nothing goes to other peers. Accepts have a history of their own, `undoAccept` and `redoAccept`, which ⌘Z and ⌘⇧Z go to when an accept is the last thing done, and once the document's history has nothing left; rejecting a reviewed block is an edit, so it answers false outside the `"edit"` mode. `goToChange(-1)` gets past a suggestion where a block moved to starts: a change moved to stays current until the cursor moves. `rejectAllChanges` puts back changes that touch in one replace, so rejecting a document of new blocks leaves no stray paragraph.

Breaking: accepting or rejecting a suggestion outside the `"edit"` mode answers false, dry run included, since the mode would drop its edit.

Comments: text typed where one overlapping comment's stretch meets another's, inside a comment, is drawn as that comment's.
