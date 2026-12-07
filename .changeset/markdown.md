---
"@editor-components/markdown": minor
"@editor-components/extensions": minor
"@editor-components/code-block": minor
"@editor-components/math": minor
"@editor-components/table": minor
"@editor-components/media": minor
"@editor-components/embed": minor
"@editor-components/mentions": minor
"@editor-components/columns": minor
"@editor-components/toc": minor
"@editor-components/page": minor
---

Markdown in and out: `@editor-components/markdown` adds `toMarkdown(doc)` and `fromMarkdown(text, schema)` over prosemirror-markdown and markdown-it, `defineMarkdownPaste()` and an opt-in `defineMarkdownCopy()`. Each package adds its nodes' rules from a `/markdown` entry (`defineExtensionsMarkdown()`, `defineTableMarkdown()`, `defineMathMarkdown()`…) through the `markdownRules` facet, and a node of your own adds one with `defineMarkdown`. What Markdown has no syntax for is a `:::` container or the node's own inline HTML. `defineMarkdownPaste` leaves `@editor-components/extensions` and no longer takes a `toHTML` converter.
