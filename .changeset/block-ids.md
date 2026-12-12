---
"@editor-components/block-ids": minor
---

First release. Stable block ids in each node's own `id` attribute (`data-block-id` in the DOM), unique through split, paste and duplicate, and kept as plain ProseMirror JSON.

Breaking: `blockIdsKey` is no longer exported; read ids with `blockIdAt` and `findBlock`.

Breaking: `findBlock(state, id)` and `blockIdAt(state, pos?)` take the state (were `findBlock(doc, id)` and `blockIdAt($pos)`): the node types that carry ids come from the extension's plugin, not from a registry keyed by schema.
