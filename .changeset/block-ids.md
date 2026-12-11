---
"@editor-components/block-ids": minor
---

First release. Stable block ids in each node's own `id` attribute (`data-block-id` in the DOM), unique through split, paste and duplicate, and kept as plain ProseMirror JSON.

Breaking: `blockIdsKey` is no longer exported; read ids with `blockIdAt` and `findBlock`.
