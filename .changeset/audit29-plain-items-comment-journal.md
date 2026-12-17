---
"@editor-components/extensions": patch
"@editor-components/comments": patch
---

A flat list's commands (Tab, Shift+Tab, Enter, Backspace) lift a plain item they leave with nothing under it out of its list in their own step, in place of a plugin that tidied after every edit and skipped merges; a bare plain item another edit or a merge leaves is valid content, drawn and written as its line. Comments put anchors back on undo and redo from one record, the documents this peer's edits went through, instead of that and the content cut from under each end as well.
