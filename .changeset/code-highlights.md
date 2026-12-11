---
"@editor-components/code-highlights": minor
---

First release. Syntax highlighting for code blocks with `@pierre/highlights` (a peer): each block keeps a live tokenizer and an edit re-tokenizes only the lines it changes. Themes are theme objects; `/languages` lists the languages.

Breaking: removed `codeTokens`; the `--editor-code-*` variables' defaults are in `@editor-components/react`'s `tokens.css`.
