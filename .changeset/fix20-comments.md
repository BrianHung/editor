---
"@editor-components/comments": minor
---

Breaking (API freeze): `Comment` is `CommentRange`, and `CommentWithAnchor` is `CommentRangeWithAnchor`; the name no longer shadows the DOM's `Comment`. With no comments, edits keep no undo journal.
