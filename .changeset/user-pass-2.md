---
"@editor-components/extensions": patch
"@editor-components/page": patch
"@editor-components/math": patch
"@editor-components/react": patch
"@editor-components/table": patch
---

Enter in a line of a list item's body (a toggle's) starts the next line there rather than the next item, and Backspace at the start of an item with a body takes it out of the list with its body, as in Notion; at the start of a callout it undoes the callout, leaving all its blocks. A page keeps the caret clear of its scroller's top and bottom edges. KaTeX counts as loaded once its common fonts are, so equations don't flash in. `scrollerOf(element)` gives the element that scrolls the text, for a popover to stay inside. In a table, ↑ and ↓ go to the cell above and below rather than the next one along the row.
