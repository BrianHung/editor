---
"@editor-components/core": minor
"@editor-components/extensions": minor
"@editor-components/basic": minor
"@editor-components/character-count": patch
"@editor-components/review": patch
---

`group: "burst"` undo grouping no longer takes edits past the character limit or outside the suggest mode: core owns ProseMirror's `composition` meta (`imeCompositionOf`, `setUndoGroup`, `undoGroupOf`).

Breaking (API freeze, see `docs/api-freeze.md`): `isHistoryTransaction` is `isUndoRedo`; `UndoGrouping` is a policy function and the built-ins are `undoGrouping.nearby`, `.burst`, `.typing`, `.word`; `defineBasicExtension`'s `quoteTrigger`/`quoteEnter` are `blockquote: BlockquoteOptions`.
