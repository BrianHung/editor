---
"@editor-components/math": minor
"@editor-components/react": patch
---

Math is edited where you choose and typed the way Markdown reads it. `defineMath({ edit })` edits an equation's TeX in a popover (the default) or `"in-place"`, in the line itself; both open from a click, an arrow key from either side or Enter, and close with Enter, Escape or an arrow key off either end. An equation's source is now its text rather than a `latex` attribute, so typing, undo and two people editing one equation merge by character. `$x^2$` and `$$x^2$$` closed in a line make inline math, `$$` and a space or Enter on an empty line a block, and Backspace right after takes either back; prices, `\$`, code spans and a match reaching back across earlier text never convert (typing `$$` after a code span ending in `$$` used to swallow the line into one equation). Plain text on the clipboard has equations in dollar signs. `setMathDraft`, `commitMath` and `cancelMath` are gone: edits go straight to the document (`setMathSource`), and `closeMath(exit)` leaves.
