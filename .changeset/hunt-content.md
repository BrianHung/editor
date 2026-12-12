---
"@editor-components/autocomplete": patch
"@editor-components/code-block": patch
"@editor-components/code-highlights": patch
"@editor-components/emoji": patch
"@editor-components/markdown": patch
"@editor-components/math": patch
"@editor-components/mentions": patch
---

Markdown: a document that opens with a horizontal rule no longer loses everything up to the next `---`. Front matter is found as YAML front matter is (`---` on the first line to a line of `---` or `...`, its first line a key or a comment), lists and mappings in it included, and a rule that opens a document is written `***` by the rule's own writer. Text that would read as syntax is escaped where it was not: `1)` and `:::` at a line's start, a character reference (`&copy;`), a bare URL's `:`, and leading whitespace, which is written `&#32;` or `&#9;` rather than becoming code. Copying part of one block puts its words on the plain-text clipboard without the block's syntax (`## `, a fence). A streamed `$$` equation stays an equation while it is open, a blank line in it included.

Code block: code ending in a newline keeps it through Markdown (the closing fence follows a newline, as prosemirror-markdown writes it). Pasted code drawn one `<div>` a line is one block.

Code highlights: a code block turned into a paragraph (Backspace at its start, `setBlockType`) loses its colours.

Math: an inline equation that dollars would not read back, right next to a letter, a digit or another equation, or holding a `$` or ending in `\`, is written as its `<span data-node="math_inline">`, which reads back as the equation. A block equation with a line ending in `$$` is written as a ```` ```math ```` fence, and such a fence reads as an equation. Bare MathML (`<math alttext>`) pastes as an equation; with `inline: false`, pasted inline math comes in as its TeX. `insertMathBlock` on an inline equation alone in its line takes the line's place.

Autocomplete: typing in the suggest mode (whose transactions also mark the text) keeps a list going, so `/` and `@` open there. A trigger after a hard break opens a list. A non-leaf inline node (an equation) counts as `￼`s, one a position, so its TeX is no query; `textBefore()` now gives a hard break as `\n`. `trigger` is null in inline code, as documented, and `matchBefore` anchors a pattern ending in an escaped `\$` at the cursor. Match ranges index the label when a letter lower-cases to more than one character (`İ`). `setCompletionList(null)` brings back the list it was mounted over, and `{ ifCurrent: id }` removes that list wherever it is, so a grid kept mounted keeps its keys after another list comes and goes.

Emoji: `useEmojiMenu`'s `query` and `insert` are the `:` query's, so inserting no longer deletes an `@mention` being typed before it.

Mentions: `[[Title]]` typed in inline code stays text.
