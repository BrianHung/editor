---
"@editor-components/core": minor
---

`changedMapping(tr)` is `tr.mapping` with each step that replaces the whole document (as y-prosemirror does for every change another peer makes) narrowed to where the document differs, found with prosemirror-model's `findDiffStart` and `findDiffEnd`. `changedRanges` reads its ranges from it, so a plugin that normalizes or redraws what changed looks at another peer's keystroke rather than the whole document, and an earlier transaction's range moves through such a step rather than growing to the document's ends.
