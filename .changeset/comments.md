---
"@editor-components/comments": minor
---

First release. Comment anchors: ranges of text that map through every edit (`commentsOf`), a binding's whole-document replace (y-prosemirror) included, two edits far apart in one replace too. The threads and their storage are your app's.

A transaction's comment effects are all read, in order, so `sequence(addComment(a), addComment(b))` keeps both.
