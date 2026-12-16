---
"@editor-components/react": patch
---

A scripted undo or redo (`document.execCommand("undo")`, as some extensions and test tools send) steps the editor's own history instead of being read back from the DOM. The browser's undo stack only holds edits the editor had already put back, so reading its replay raced React's drawing and could throw or lose the editor.
