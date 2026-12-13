---
"@editor-components/media": patch
"@editor-components/extensions": patch
"@editor-components/markdown": patch
---

Media: a width or height under half a pixel, in Markdown or pasted HTML, is read as none rather than throwing; a fractional one is rounded.

Flat lists: Markdown writes the block after an item once. It was written again as an item of the list, so each save added a copy.

Markdown: an item that is only a task's box (`- [ ]`, `- [x]`) reads as an empty to-do, as an empty to-do is written; it read back as a bullet whose text was `[ ]`.
