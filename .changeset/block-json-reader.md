---
"@editor-components/extensions": minor
---

Breaking: `notionPaste()` from `/clipboard/notion` is `blockJSON` from `/clipboard/block-json`, a reader of the block-JSON clipboard format that you register with `clipboard.sourceReaders.of(blockJSON)`. `NotionBlock` and `NotionBlockContext` are `JSONBlock` and `JSONBlockContext`, and the source is `"blockJSON"`.
