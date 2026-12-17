---
"@editor-components/core": patch
"@editor-components/extensions": patch
---

- An undo group is a meta of its own: `setUndoGroup` no longer writes ProseMirror's `composition` meta, so `undoGrouping.burst` and `undoGrouping.typing` leave an IME's text whole under a character limit and unsuggested until its composition ends.
- A transaction appended to another (the suggest mode's record of a composition) stays in that one's undo step under every grouping.
