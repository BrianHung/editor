---
"@editor-components/extensions": patch
---

Deleting a folded toggle no longer folds the toggle that moves into its place, locally or from a peer. Another peer's space no longer splits your undo step (`groupWords`). `turnInto` with `children`, asked without `dispatch` on a block selection, makes no state: the selection on the blocks' text is the first step of what it runs. Copying items 3–4 of a flat numbered list writes them as 3 and 4. `<ol start="0">` reads as 0. A Notion clipboard block listed under itself is left out there instead of overflowing the stack. A tight item whose nested numbered list starts at other than 1 is written loose, with a blank line before the nested list, so it reads back as a list in both list models. Folding, focus mode and invisible characters stay out of the undo history.

`isFixed(node, parent)` from `/block-actions`: whether a node is fixed in place rather than a block (a page's title, a table's row or cell), for selections over blocks.
