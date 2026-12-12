---
"@editor-components/markdown": patch
"@editor-components/table": patch
"@editor-components/code-block": patch
"@editor-components/autocomplete": patch
"@editor-components/toc": patch
"@editor-components/review": patch
"@editor-components/extensions": patch
"@editor-components/mentions": patch
"@editor-components/mermaid": patch
"@editor-components/block-handle": patch
"@editor-components/emoji": patch
"@editor-components/page": patch
"@editor-components/embed": patch
"@editor-components/media": patch
"@editor-components/link-popover": patch
---

Table Markdown escapes every `|` in a cell's written Markdown, rather than rebuilding the cell's nodes with escaped text and attributes: a mention's id or label, an image's attributes and an equation's TeX no longer split the row, and an equation's TeX is written as it is, not with `\|` in it. `inlineMarkdown(state, node, escaping)` from `@editor-components/markdown` is what it writes with: a node's inline content as a Markdown string, text's own escape of `escaping` left out.

A code block in the language `math` is written ```` ```math {} ````, so it reads back as code rather than as an equation, which a bare ```` ```math ```` is.

Markdown escapes what would start a block in a line after a hard break (`- `, `# `, `1. `, `> `, `===`), so a Shift+Enter list stays lines of its paragraph. Text a linkifier would read as a link stays text in any case: `HTTPS://`, `mailto:` and a bare email address are escaped as lower-case `https://` was.

Autocomplete: Enter or Tab held on a waiting list goes on to the text when the source answers with no list, as the README says, rather than being lost; a list kept open empty is dismissed. `textBefore()` reads at most 250 characters back from the cursor, as CodeMirror's `matchBefore` does, so a keystroke in a long block reads a bounded slice, and a `spaced` query no longer crosses a line break.

Table of contents: inserting with a block selected whole in a quote or a list item puts it right after that block, not after the quote or item.

Mentions: an untitled mention (a link with no title, which shows its address) writes an empty `data-label` in its HTML, and HTML with a `data-label` reads that as the label, so it reads back untitled.

Mermaid: `setCodePreview` fails without `defineMermaid`, where the block has no `preview` to set, rather than dispatching a step that changes nothing.

One helper for each of: the token closing an open one (`closingToken`, exported from markdown beside `tokenAttrs`), Backspace after a list, whether a node holds list items, whether a table has a header row or column (`hasTableHeader`, exported from table; the sticky header row now reads it as prosemirror-tables does, merged cells included), and selecting a block from its handle (block-handle uses `selectBlock` from block-actions).

Emoji: `:smile:` typed at the start of a line after a hard break becomes 😄, as at a block's start.

Page: joining the block below into the title strips its marks (`clearIncompatible`) and joins with `tr.join`, in one undo step, whether or not more blocks follow.

Color: `setColor` over text and inline code colors only the text, with no step for the code, and fails over code alone; `blockColorOf` under a node selection reads the selected block, the one `setBlockColor` colors.

To-dos: Enter over a selection in a ticked to-do starts the next one unticked, as at a cursor, instead of copying the tick.

Markdown: `closingToken` reads on from the token asked about rather than from the start, so the to-do and container rules, which ask it of each item in turn, read a long list in linear time (8,000 to-dos took half a second).

Embed: a looked-up bookmark picture or icon given as a path is resolved against the bookmark's link, as the Markdown reader already did; `bookmarkPicture(src, page)` is exported, the one helper both use.

Media: files uploaded at the selection on an empty line go in place of the line, as `insertMedia` puts a block, rather than above it.

Link popover: the open link editor stays open through an edit kept out of the undo history (an upload finishing, a bookmark card arriving), as it does through another peer's; an edit or selection change here still closes it.

Code block: adding a caption is undoable; the figure goes in with a plain gap replace rather than a structure one, which history couldn't invert.

Turn into a list: a selection of list items and loose blocks wraps the loose blocks too, rather than changing the items' lists and dropping the rest; only a selection of items alone is changed in place.

Review: accepting a reviewed block is no longer a document step (the `reviewBase` step is gone), so nothing about it goes through collaboration; the review keeps its accepts' own undo history, which Undo and Redo walk in order with the document's. An unchanged document is not marked changed. Rejecting a reviewed block answers false outside the edit mode (comment, view and suggest modes), where it did nothing.
