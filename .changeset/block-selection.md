---
"@editor-components/block-selection": minor
---

First release. Blocks selected as blocks, to delete, move, copy or turn into something else (`defineBlockSelection`, `BlockSelection`, `isBlockSelection`, `selectedBlocksOf`, `keepBlockSelection`, `useSelectedBlocks` in `/react`). `BlockSelection` is exported as a class, as prosemirror-state exports `NodeSelection`: `BlockSelection.create(doc, anchor, head)` selects from one block to another, and its JSON, `{ type: "block", anchor, head }`, reads back through `Selection.fromJSON`. A box dragged in the margin measures the editor's text inside its padding, so in a padded editor it selects the blocks beside it, and a box only in the padding above or below them selects none. A typed character over selected blocks does nothing, as in Notion; `defineBlockSelection({ typingReplaces: true })` lets it replace them. An IME composition or Android's typing through the DOM can't erase them either: a composition starts after them (or in their place, with `typingReplaces`).

Breaking: `BlockSelection` throws a `RangeError` for positions that don't bound a run of sibling blocks (from `create`, `fromJSON` or its constructor) rather than making a selection that selects nothing whole.

Breaking: `selectBlocks`, `selectBlockAtCursor`, `extendBlockSelection`, `moveBlockSelection`, `selectAllBlocks`, `editBlockSelection` and `deleteBlockSelection` are no longer exported; the keys run them (Escape, Shift+↑↓, ↑↓, ⌘A, Enter, Delete), and `isBlockSelection` narrows a selection to read its `blocks`.
