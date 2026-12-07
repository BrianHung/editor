---
"@editor-components/extensions": minor
"@editor-components/table": minor
"@editor-components/code-block": patch
"@editor-components/block-selection": patch
"@editor-components/block-handle": patch
"@editor-components/react": patch
---

`defineBasicExtension` and `BasicExtensionOptions` leave the extensions root: import them from `@editor-components/extensions/basic`, the one entry that needs `@editor-components/code-block`, which is now an optional peer. Dragging a table's "+" bars previews the rows and columns as decorations (`previewTableResize`, `tableResizePreview`) and changes the document once, when the drag ends. A click in another cell after a cell selection puts the cursor there before the next key. A caption typed a key at a time undoes as one step, split by history's `newGroupDelay`. A margin drag starts a box in an editor inside a dialog or a label.
