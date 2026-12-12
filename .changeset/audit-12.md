---
"@editor-components/review": patch
"@editor-components/extensions": patch
---

Review: accepting a removed block that is the base's only block no longer throws; the base is left an empty paragraph, and the new block shows as changed from it.

Review: accepts have a history of their own, `undoAccept` and `redoAccept`, apart from the document's. ⌘Z goes to it when an accept is the last thing done (right after accepting, or after taking back an accept made right after the one before it), and once the document's history has nothing left; ⌘⇧Z likewise. An accept is never taken back ahead of an edit made after it. The review no longer follows prosemirror-history's depth through its cuts and rebases, and no longer depends on the order of the plugins. `acceptAllChanges` dispatches one transaction.

Turn into: Quote or Callout on a toggle heading in a list item no longer throws (only real list items change their list in place). A selection with blocks already of the kind and others (a bullet and the paragraph after it, made Bulleted) makes the others that kind beside them, joined into the same list or quote, rather than doing nothing.
