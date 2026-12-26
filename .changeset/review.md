---
"@editor-components/review": minor
---

First release. Changes to review with one model: suggestions recorded as they are made (`defineSuggestions()`) and the changes between two documents (`defineReview()`), listed by `changesOf(state)` and accepted or rejected one at a time or all at once.

Breaking (API freeze, see `docs/api-freeze.md`): `undoAccept` and `redoAccept` are `undoAcceptChange` and `redoAcceptChange`; `diffBlocks`, `ReviewChange`, `ReviewRange` and `TextChange` are no longer exported: compare two documents with `showReview(before)` and read the changes with `changesOf`.
