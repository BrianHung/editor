---
"@editor-components/block-selection": minor
---

First release. Blocks selected as blocks, to delete, move, copy or turn into something else (`defineBlockSelection`, `selectedBlocksOf`, `blockRangeOf`, `useSelectedBlocks` in `/react`). A typed character over selected blocks does nothing, as in Notion; `defineBlockSelection({ typingReplaces: true })` lets it replace them.
