---
"@editor-components/core": patch
---

A mark's `excludes` may name a mark or group the editor doesn't have: it is left out rather than failing the schema, so inline code can exclude links in an editor with or without them.
