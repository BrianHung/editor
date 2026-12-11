---
"@editor-components/react": patch
---

`Editor.Root` keeps the newest selection for a transaction made from an older state that leaves the selection alone: a plugin view dispatching before a render reached it (an upload's progress) no longer puts back a caret that was just moved.
