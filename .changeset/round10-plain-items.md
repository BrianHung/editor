---
"@editor-components/extensions": minor
"@editor-components/react": patch
---

Flat lists have a `"plain"` item: a block with blocks under it and no marker. Shift+Tab on a line in an item's body makes one beside the item, holding the blocks after it, where it made an item of the item's kind (a toggle with an arrow); the line stays the plain line it was, as in Notion. Enter at the end of its line starts the first block under it, and once nothing is under it, it is its line again. Markdown writes its blocks side by side, and copied HTML keeps it for pasting back.

Fixes: a toggle moved past in suggest mode keeps its fold; a newline joined into a paragraph from a code block anywhere in it becomes a line break.
