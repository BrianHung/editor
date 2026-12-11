---
"@editor-components/block-selection": minor
---

First release. Blocks selected as blocks, to delete, move, copy or turn into something else (`defineBlockSelection`, `isBlockSelection`, `selectedBlocksOf`, `keepBlockSelection`, `useSelectedBlocks` in `/react`). A typed character over selected blocks does nothing, as in Notion; `defineBlockSelection({ typingReplaces: true })` lets it replace them.

Breaking: the `BlockSelection` class is exported as a type only, and `selectBlocks`, `selectBlockAtCursor`, `extendBlockSelection`, `moveBlockSelection`, `selectAllBlocks`, `editBlockSelection` and `deleteBlockSelection` are no longer exported; the keys run them (Escape, Shift+↑↓, ↑↓, ⌘A, Enter, Delete), and `isBlockSelection` narrows a selection to read its `blocks`.
