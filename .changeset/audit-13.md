---
"@editor-components/media": patch
"@editor-components/extensions": patch
---

Media: a width or height under half a pixel, in Markdown or pasted HTML, is read as none rather than throwing; a fractional one is rounded.

Flat lists: Markdown writes the block after an item once. It was written again as an item of the list, so each save added a copy.
