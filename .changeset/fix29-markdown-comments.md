---
"@editor-components/markdown": minor
"@editor-components/math": patch
"@editor-components/extensions": patch
"@editor-components/comments": patch
---

Markdown reads back as it writes, by construction: an equation in a line is always `$…$` (read as pandoc reads it, a digit after it written as a reference through the new rule field `escapeAfter`); what starts a block is escaped where the output line starts, not where a text node does; emphasis never opens into a run its own character just closed (`__`, `_` or `<strong>`/`<em>` there, through the new `closedBefore`); inline code keeps spaces and backticks at its ends; and whitespace at a mark's ends is moved out before writing. Comments: an undo past where the journal began (a comment added while typing) no longer drops the anchors that redo puts back.
