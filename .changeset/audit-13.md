---
"@editor-components/media": patch
"@editor-components/extensions": patch
"@editor-components/markdown": patch
---

Media: a width or height under half a pixel, in Markdown or pasted HTML, is read as none rather than throwing; a fractional one is rounded.

Flat lists: Markdown writes the block after an item once. It was written again as an item of the list, so each save added a copy.

Markdown: an item that is only a task's box (`- [ ]`, `- [x]`) reads as an empty to-do, as an empty to-do is written; it read back as a bullet whose text was `[ ]`.

Turn into: a list item or toggle heading whose children end with a block a text selection can't end in (a divider, a table) takes it along into what it becomes, rather than throwing, in the dry run as in the run. With `children`, the dry run answers whether the run changes the document: it said yes where a nested item was numbered already and the run did nothing, and a flat list's item holding captioned code said yes and changed nothing.

Keys: Backspace's and Delete's other keys (Mod-Backspace, Shift-Backspace, Mod-Delete, and on macOS Ctrl-h, Alt-Backspace, Ctrl-d and the rest) run `deleteBackward` and `deleteForward`, so every extension's Backspace and Delete handlers apply to them. They ran ProseMirror's own commands, so Mod-Backspace at the start of a list item joined it to the item above where Backspace lifts it out.
