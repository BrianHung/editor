---
"@editor-components/core": minor
"@editor-components/toolbar": patch
---

`readDOMSelection(view)` in `@editor-components/core/binding` reads the browser's selection into the state when it changed since the view last read or wrote it. The bubble menu calls it when a pointer is released, so a tap's caret, or a double-click's word in a view that can't be edited, is no longer drawn over by the old selection; it tells the release at once again.
