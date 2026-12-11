---
"@editor-components/markdown": minor
---

First release. Markdown in and out: `toMarkdown(doc)` and `fromMarkdown(text, schema)` over prosemirror-markdown and markdown-it, `defineMarkdownPaste()` and an opt-in `defineMarkdownCopy()`. Each package adds its nodes' rules from its `/markdown` entry through the `markdownRules` facet, and a node of your own adds one with `defineMarkdown`.

`streamMarkdown(schema)` reads Markdown as it arrives: `push(chunk)` gives the document so far, parsing only the blocks still being written, so finished blocks stay the same nodes, and the open block reads as it will once finished; `done()` gives the document exactly as `fromMarkdown` reads it.

What no rule reads is kept as text: inline syntax whose node the schema lacks keeps its delimiters (`$x^2$` in a schema with block equations only reads back as `$x^2$`, not `x^2`).
