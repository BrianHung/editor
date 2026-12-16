---
"@editor-components/extensions": minor
---

- `defineMarkdownMarks({ show: "at-caret" })` shows the delimiters only around the marked runs the caret is in or beside (or the selection touches); `"always"` stays the default.
- Shift-Tab on a line in an item's body, with blocks after it the line can't hold, splits the item there: the line becomes an item of the same kind beside the one it left, and the blocks after it nest under it, rather than coming out beside it.
