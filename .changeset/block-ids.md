---
"@editor-components/block-ids": minor
---

First release. Stable block ids in each node's `id` attribute (`data-block-id` in the DOM), unique through split, paste and duplicate.

Breaking (API freeze, see `docs/api-freeze.md`): the `generate` option is `generateId`, and `BLOCK_ID` is no longer exported (the attribute is `id`).
