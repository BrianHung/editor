---
"@editor-components/react": patch
---

`Editor.Root`'s `mode` prop runs `setMode`, so a new `mode` applies even after a part switched the mode itself.
