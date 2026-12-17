---
"@editor-components/collaboration": patch
---

`defineLoroSync` keeps a change kept out of the history (`skipHistory`) out of `LoroUndoPlugin`'s undo too: an undo no longer takes back an upload's address or a link's title, or brings back blocks moved to another page.
