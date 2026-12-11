---
"@editor-components/extensions": patch
---

A line break in the paragraph right after a block stays in that paragraph in Markdown. prosemirror-markdown 1.14's own writer for it calls `write`, which put the blank line closing the block before into the paragraph, after its first words, and in a quote added a second `>`; it is now written as inline text, `text("\\\n", false)`, as the text node is. Mentions (dates, statuses, link mentions), inline math and inline images were already written that way; a test now holds each of them, first in a paragraph and after a word, right after a toggle, code block, list, quote and table.
