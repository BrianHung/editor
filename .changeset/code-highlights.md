---
"@editor-components/code-highlights": minor
---

First release. Syntax highlighting for code blocks with `@pierre/highlights` (a peer): an edit re-tokenizes only the code blocks it touched, and in each only the lines it changed, mapping every other decoration through it. The state holds only decorations; each block's live tokenizer is a cache beside it, so a dry run or a state never shown can't put highlighting out of step. Themes are theme objects; `/languages` lists the languages.

Breaking: removed `codeTokens`; the `--editor-code-*` variables' defaults are in `@editor-components/react`'s `tokens.css`.
