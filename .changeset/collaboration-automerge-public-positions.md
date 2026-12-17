---
"@editor-components/collaboration": patch
---

`/automerge` maps positions through @automerge/prosemirror's public `pmDocFromSpans` and `pmNodeToSpans`, no longer importing its unexported `dist/traversal.js`, so any 0.2 release that keeps its public API works.
