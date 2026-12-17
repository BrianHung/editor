---
"@editor-components/core": patch
---

A step whose map is empty but whose content changed (undoing a mark put over another of its type, a `MarkSetStep`) now reports where it wrote in `changedRanges`, so suggestion and review lists follow such an undo. `sequence` no longer half-applies: a filter refusing one command's transaction refuses the sequence.
