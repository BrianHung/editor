---
"@editor-components/review": patch
---

Suggestions: accepting or rejecting one suggestion settles that one alone, whatever it is. Rejecting a Turn into, a heading's level or another block format changed nothing yet answered true, and settling one suggestion settled every format suggested in the document with it. Each suggestion's marks are now settled here rather than by prosemirror-suggest-changes' commands, and a command that would change nothing answers false.

Suggestions: a change's `kind` says what the suggestion does. Text typed or pasted over is `"replace"`, and a mark or a Turn into suggested, which keeps the text, is `"format"`; both said `"delete"`, the kind of their first piece.
