---
"@editor-components/markdown": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): `markdownRule.of(rule)` replaces `defineMarkdown(rule)`, and `markdownCopy()` and `markdownPaste()` replace `defineMarkdownCopy()` and `defineMarkdownPaste()`. The `markdownRule` facet, the rule types and the writer helpers moved to `@editor-components/markdown/rules`, an entry without markdown-it or prosemirror-markdown, for features to import.
