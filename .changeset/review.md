---
"@editor-components/review": minor
---

First release. Changes to review, with one model for both kinds: suggestions recorded as they are made (`defineSuggestions()`, in the suggest mode, on prosemirror-suggest-changes), and the changes between two documents, shown in place block by block (`defineReview()`, `showReview(before)`). `changesOf(state)` lists both as `Change`s (`{ id, kind, from, to, source }`); `acceptChange(id | "all")`, `rejectChange(id | "all")` and `selectChange(target)` work on either, and `currentChangeOf(state)` is the one moved to. `proposeEdit(command)` records a command's edit as a suggestion in any mode, for an agent or an inline prompt. `useReview()` in `/react` steps through them.
