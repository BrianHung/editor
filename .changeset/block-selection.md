---
"@editor-components/block-selection": minor
---

First release. Blocks selected as blocks, to delete, move, copy or turn into something else (`defineBlockSelection`, `isBlockSelection`, `selectedBlocksOf`, `keepBlockSelection`, `useSelectedBlocks` in `/react`). A typed character over selected blocks does nothing, as in Notion; `defineBlockSelection({ typingReplaces: true })` lets it replace them. An IME composition or Android's typing through the DOM can't erase them either: a composition starts after them (or in their place, with `typingReplaces`).

Breaking: the `BlockSelection` class is exported as a type only, and `selectBlocks`, `selectBlockAtCursor`, `extendBlockSelection`, `moveBlockSelection`, `selectAllBlocks`, `editBlockSelection` and `deleteBlockSelection` are no longer exported; the keys run them (Escape, Shift+↑↓, ↑↓, ⌘A, Enter, Delete), and `isBlockSelection` narrows a selection to read its `blocks`.
