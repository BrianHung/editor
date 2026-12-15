---
"@editor-components/media": patch
"@editor-components/extensions": patch
"@editor-components/code-block": patch
"@editor-components/markdown": patch
"@editor-components/columns": patch
"@editor-components/embed": patch
"@editor-components/comments": patch
"@editor-components/table": patch
"@editor-components/review": patch
"@editor-components/block-selection": patch
"@editor-components/core": patch
---

Media: a width or height under half a pixel, in Markdown or pasted HTML, is read as none rather than throwing; a fractional one is rounded.

Flat lists: Markdown writes the block after an item once. It was written again as an item of the list, so each save added a copy.

Markdown: an item that is only a task's box (`- [ ]`, `- [x]`) reads as an empty to-do, as an empty to-do is written; it read back as a bullet whose text was `[ ]`.

Turn into: a list item or toggle heading whose children end with a block a text selection can't end in (a divider, a table) takes it along into what it becomes, rather than throwing, in the dry run as in the run. With `children`, the dry run answers whether the run changes the document: it said yes where a nested item was numbered already and the run did nothing, and a flat list's item holding captioned code said yes and changed nothing.

Keys: Backspace's and Delete's other keys (Mod-Backspace, Shift-Backspace, Mod-Delete, and on macOS Ctrl-h, Alt-Backspace, Ctrl-d and the rest) run `deleteBackward` and `deleteForward`, so every extension's Backspace and Delete handlers apply to them. They ran ProseMirror's own commands, so Mod-Backspace at the start of a list item joined it to the item above where Backspace lifts it out.

Columns: Backspace at the start of a column joins its line into the column before only when that column ends with a line that takes the line as it is. A column ending with code that can't take the line's marks or breaks, captioned code, a table or a divider has that block selected instead, as on the page; the line used to be split into the code and the row lost. Backspace at the start of a line after a row joins it to the row's last column, rather than making it a column of its own.

Markdown: a `+` before a tab at a line's start is escaped, and `1.` before a tab keeps its tab, so neither reads back as a list. A link's title with a backslash (`a\`, `a\*b`) is written with the backslash escaped, as an image's is; it turned the link into text or lost the backslash. A numbered list from 0, nested or flat, keeps its 0.

Markdown: reading no longer depends on the order the Markdown extensions are added in. A container's attributes are read, and a caption container's body joined into its caption, right after markdown-it's inline rule, ahead of every rule that rewrites tokens, so an image in an embed's or video's caption stays in it. A task item's box is put on its item token by one rule right after the task list plugin's, so flat lists and to-dos read tasks the same way whatever runs first. An image alone on a to-do's line stays in the line; it could be read as an image block and lost from a to-do.

Copy: only a flat list's items, written as `<ul>` and `<ol>`, are joined into one list per run, and a numbered run that starts again is a list of its own. Two numbered lists side by side, or a toggle list beside a bulleted one, used to paste back as one list. A flat numbered item keeps its number when pasted back.

Comments: undo puts a comment's ends back by position. Each end keeps the content deleted from under it as a slice, where it was and how far into it the end was, and an undo or redo that puts the same content back at the same place puts the end back; earlier cuts inside that content come back with it. It used to rebuild deleted text as strings and compare a count of characters with a count of positions, so a deletion at a comment's start followed by Enter, a deletion across paragraphs, and Backspace over a word then typing, each undone, cut the comment short or orphaned it.

Turn into keeps a nested item at its level and every block's id. A block already the kind asked for (a bullet made bulleted, a quote made a quote) stays as it is rather than being toggled out of its list or quote. A flat list's items take the new kind where they are, one at a time, so a quote holding items is never wrapped in a list. Turning blocks into a list makes each an item, a heading or to-do made its paragraph. The commands that change a textblock's type (`setParagraph`, `setHeading`, `setChecklist`, `setCodeBlock`) keep the attributes both types have, a block id among them, through the new `setTextblockType`, so a block keeps its id without block-ids having to give it back, and lines made one code block keep the first's.

Tables: a row or column covers the whole span of every merged cell in it, not only those at its ends, so duplicating a row through a merged cell in its middle puts the copy after the cell rather than stretching it. Blocks pasted into a cell join its text a line each, with line breaks, as a cell's HTML is read, rather than splitting the table around them.

Review: rejecting a reviewed block's change closes the history, so it is its own undo step even right after typing in the block, as its documentation says.

Suggestions: every edit in the suggest mode is recorded. prosemirror-suggest-changes records it first (typing, Enter, a join, a type changed), kept where accepting and rejecting it settle exactly; anything else (a code block's text, a paste, a list made, a mark, a divider) is recorded as the blocks it changed replaced, the old ones marked deleted and the new ones inserted, so rejecting gives the document back exactly and accepting leaves exactly the edit. An edit that changes a block marked deleted, anywhere in its range, is refused and the block selected, so accepting never brings deleted text back. Accepting and rejecting settle whole blocks themselves, which prosemirror-suggest-changes did by the text around them and threw on at the document's start. `sequence` applies its commands' steps past the mode, which judges the transaction it dispatches whole, so Turn into a list, a toggle or a quote is suggested rather than doing nothing.

Turn into on blocks selected as blocks turns them as a cursor in them would: an item's title is turned and its children stay after it, where the block selection, mapped through the item leaving its list, used to miss the title and leave it a paragraph. And the blocks stay selected when a table or a code block is at an end of them.

Notion paste: its clipboard blocks are read as untrusted, so damaged or unexpected JSON leaves out what it can't read rather than throwing.

Markdown: a tight list whose first item is empty reads back tight. Its tightness was read from the first item's paragraph, which an empty item doesn't have.

Flat lists: Shift-Tab in a code figure under an item no longer throws (prosemirror-flat-list's dedent fails there); it does nothing, and says so when asked.
