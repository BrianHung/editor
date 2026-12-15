---
"@editor-components/markdown": minor
---

First release. Markdown in and out over prosemirror-markdown and markdown-it: `markdown.serialize(doc)`, `markdown.parse(text)`, `markdownSlice(state, text)`, `defineMarkdownPaste()` and `defineMarkdownCopy()`, with each package adding its nodes' rules through the `markdownRules` facet.
