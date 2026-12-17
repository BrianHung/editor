---
"@editor-components/core": minor
"@editor-components/review": minor
"@editor-components/extensions": patch
"@editor-components/media": patch
"@editor-components/embed": patch
"@editor-components/mentions": patch
---

`allowDocChange` now only lets a change past the mode's guard; the suggest mode still records it. `directEdit(tr)` marks an edit that can't be a suggestion, which the suggest mode and `proposeEdit` let in as it is, and `bookkeeping(tr)` marks the app's own writes: past the guard, never a suggestion, and out of the undo history. Uploads, bookmark cards and link titles are bookkeeping; Move to is a direct edit.
