---
"@editor-components/columns": patch
---

A block can leave its column, which keeps other blocks, for a new column beside it. `setColumnWidths` refuses a width that isn't positive or scales under `MIN_COLUMN_WIDTH`. `insertColumns` works on a block selected whole at the top level. `wrapInColumns` keeps a selection of whole blocks as it was, rather than making a text selection between blocks.
