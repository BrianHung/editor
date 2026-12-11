---
"@editor-components/markdown": minor
---

First release. Markdown in and out: `toMarkdown(doc)` and `fromMarkdown(text, schema)` over prosemirror-markdown and markdown-it, `defineMarkdownPaste()` and an opt-in `defineMarkdownCopy()`. Each package adds its nodes' rules from its `/markdown` entry through the `markdownRules` facet, and a node of your own adds one with `defineMarkdown`.
