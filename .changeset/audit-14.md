---
"@editor-components/review": patch
"@editor-components/core": minor
---

Suggestions: accepting or rejecting one suggestion settles that one alone, whatever it is. Rejecting a Turn into, a heading's level or another block format changed nothing yet answered true, and settling one suggestion settled every format suggested in the document with it. Each suggestion's marks are now settled here rather than by prosemirror-suggest-changes' commands, and a command that would change nothing answers false.

Suggestions: a change's `kind` says what the suggestion does. Text typed or pasted over is `"replace"`, and a mark or a Turn into suggested, which keeps the text, is `"format"`; both said `"delete"`, the kind of their first piece.

Suggestions: an edit over a whole block suggested for deletion is recorded rather than refused. Deleting, typing or pasting over a range holding one, Select All and Delete, or a mark over it leave the struck block as it is, still its own suggestion, and record the rest. Only an edit that changes a struck block otherwise (typing in it, a join into it, a range starting or ending inside it, a Turn into over it) is refused, as the review README says.

Suggestions: a join into a code block no longer brings back text suggested for deletion (the code block, which takes no marks, cleared the deletion mark off it), and typing over a range that can't close up goes on after what was typed rather than over it. The cursor after a recorded edit is where the edit put it, not after what was deleted.

Suggestions: a block whose type is suggested and that then holds what its old type can't (a code block made a heading and split by Enter, or turned into a list item) is recorded as the blocks replaced, rather than throwing out of the dispatch. Settling never gives a block back a type its content doesn't fit, and settling an inserted block takes the breaks left in a code block in it with it.

Core: `randomId()` adds 12 random hex characters from `crypto.getRandomValues`, which works on plain-http pages where `randomUUID` doesn't. Block ids, suggestions and uploads make their ids with it, where each package had its own copy.
