---
"@editor-components/comments": minor
---

First release. Comment anchors: ranges of text that map through every edit (`commentsOf`), a binding's whole-document replace (y-prosemirror) included, two edits far apart in one replace too. The threads and their storage are your app's.

A transaction's comment effects are all read, in order, so `sequence(addComment(a), addComment(b))` keeps both.

Breaking: `addComment` throws a `RangeError` for a range outside the document, as resolving a position does, rather than anchoring the comment to the clamped range.

Breaking: `setComments` throws a `RangeError` for an anchor outside the document or ending before it starts, as `addComment` does, rather than clamping it.
