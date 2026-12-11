---
"@editor-components/table": minor
"@editor-components/react": minor
---

Dragging a table's row or column grip moves the line, as Notion's grips do: `useTableControls()` has `moving` (the line, where it would land and an anchor for the drop line) and `getMoveProps(axis)`, which `TableControls.Grip` spreads; the release moves it with `moveTableLine` (prosemirror-tables' `moveTableRow` and `moveTableColumn`) in one undo step, never above a header, and Escape leaves it. `TableControls.Drop` is the drop line, and the registry's `table-controls` draws it in the accent color. A press that doesn't move still opens the menu.

`moveTableLine` is its own undo step, as the line's other actions are, rather than joining the typing just before it.
