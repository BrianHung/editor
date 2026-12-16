---
"@editor-components/review": minor
---

`blocksReplaced`: an edit recorded as its blocks replaced carries an effect, heard once the transaction is applied (`onEffect(blocksReplaced, …)`); `onBlocksReplaced` is that listener, no longer called from the dispatch filter. `ReplacedBlocks.reason` is a code (`BlocksReplacedReason`: `"not-invertible"`, `"cursor-in-struck"`, `"cursor-moved"`, `"struck-taken"`, `"settles-differently"`, `"threw"`), its words in `message` and `blocksReplacedReasons`.
