---
"@editor-components/markdown": patch
"@editor-components/table": patch
"@editor-components/code-block": patch
---

Table Markdown escapes every `|` in a cell's written Markdown, rather than rebuilding the cell's nodes with escaped text and attributes: a mention's id or label, an image's attributes and an equation's TeX no longer split the row, and an equation's TeX is written as it is, not with `\|` in it. `inlineMarkdown(state, node, escaping)` from `@editor-components/markdown` is what it writes with: a node's inline content as a Markdown string, text's own escape of `escaping` left out.

A code block in the language `math` is written ```` ```math {} ````, so it reads back as code rather than as an equation, which a bare ```` ```math ```` is.

Markdown escapes what would start a block in a line after a hard break (`- `, `# `, `1. `, `> `, `===`), so a Shift+Enter list stays lines of its paragraph. Text a linkifier would read as a link stays text in any case: `HTTPS://`, `mailto:` and a bare email address are escaped as lower-case `https://` was.
