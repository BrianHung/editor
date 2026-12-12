---
"@editor-components/review": patch
"@editor-components/extensions": patch
"@editor-components/table": patch
"@editor-components/code-highlights": patch
"@editor-components/markdown": patch
"@editor-components/comments": patch
"@editor-components/code-block": patch
"@editor-components/page": patch
"@editor-components/embed": patch
"@editor-components/autocomplete": patch
"@editor-components/math": patch
"@editor-components/columns": patch
---

Review: accepting a removed block that is the base's only block no longer throws; the base is left an empty paragraph, and the new block shows as changed from it.

Review: accepts have a history of their own, `undoAccept` and `redoAccept`, apart from the document's. ⌘Z goes to it when an accept is next (right after accepting, after taking back an accept made right after the one before it, or once the document's undo is back where the accept was made), and once the document's history has nothing left; ⌘⇧Z likewise. Edit, accept, edit undoes in the reverse of that order. An accept is never taken back ahead of an edit made after it. The review no longer follows prosemirror-history's depth through its cuts and rebases, and no longer depends on the order of the plugins. `acceptAllChanges` dispatches one transaction.

Turn into: Quote or Callout on a toggle heading in a list item no longer throws (only real list items change their list in place). A selection with blocks already of the kind and others (a bullet and the paragraph after it, made Bulleted) makes the others that kind beside them, joined into the same list or quote, rather than doing nothing. A block under a quote or callout counts as in it however far up, as `toggleWrap` reads it, so that quote or callout stays whole; for a list, a block counts up to the nearest item it is a child of. In such a selection a quote or callout wraps each stretch of the other blocks where it is, in one transaction, so no selected block is left out and nothing unselected moves. Blocks in different columns are wrapped each in their own column, and a Quote or Callout across columns whose blocks are all quoted already is refused, so a row is never dissolved; lists across columns are made in each column.

Table: `moveTableLine` moves rows and columns with merged cells, a merged cell taking the lines it spans with it, rather than throwing (the drag preview asked it too). The lines are deleted and inserted again, steps that map, so another peer typing in the table keeps the typing anywhere but in the moved lines; it used to replace the whole table.

Code highlights: adding or removing a code block's caption keeps its colours, and a block turned into an equation drops them. An edit at the start of code that begins with a blank line no longer makes Pierre throw.

Markdown: a line break in a heading is written `<br>`, so the heading reads back whole. A paragraph that is only `+` or `1.`, a heading's closing `#`s, a `\` in a container's attribute and a scheme after an underscore (`_http://`) are escaped. `---`, a heading and `---` are no longer read as front matter. A link's address with a space is written `<a b.html>`. Writing to-dos and reading toggle lists take linear time. `inlineMarkdown` writes with a `MarkdownSerializerState` of its own and no longer returns null.

Comments: undoing a deletion that cut an end of a comment (a selection from inside it to past it, or backspacing from inside its end) puts the end back, as undoing one that orphaned it does.

Lists: Backspace at the start of any item makes it text where it is, as its doc says: a top-level item leaves the list, which splits around it, and a nested one becomes a line of the item above. A one-line item used to join the item above.

Code block: Backspace at the start of captioned code takes it out of its figure and makes it a paragraph, its caption the paragraph after; it did nothing.

Page: Backspace or Delete over an empty paragraph that is the only line below the title no longer records an empty undo step; an empty heading or code block there still becomes a paragraph.

Embed: `bookmarkPicture` is no longer exported from the root (it was marked internal). A bookmark read from HTML resolves its pictures against its page, as one made from a link does.

Docs: autocomplete's held key, math's error part, code-block's `math {}` fence and the review's history of accepts are described as they work.

Columns: Backspace at the start of a column's first line joins it into the column before only for a paragraph or heading, alone or in quotes and callouts. A list item (nested or flat), a to-do or a toggle heading that begins a column becomes text where it is, as it does anywhere else; block keys turn a to-do that is first in a column into text, as they do on the page. A heading first in the first column becomes text too; first in a later column, it still joins the column before.

Table: a row or column dragged over lines merged together draws its drop line where it will land, past them. `hasTableHeader` is no longer exported from the root (it was marked internal).

Markdown: `closingToken` pairs tokens by counting opens and closes rather than by `level`, so a toggle holding a captioned code block or an image reads back whatever order the Markdown extensions are added in, and a list holding a captioned code block before a to-do no longer throws.
