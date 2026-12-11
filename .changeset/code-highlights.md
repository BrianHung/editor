---
"@editor-components/code-highlights": minor
---

First release. Syntax highlighting for code blocks with `@pierre/highlights` (a peer): an edit re-tokenizes only the code blocks it touched, and in each only the lines it changed, mapping every other decoration through it. The state holds the decorations and each editor's own tokenizers, made when the state is, so two editors from one extension never share one, and destroying one frees only its own; a dry run or a state never shown can't put highlighting out of step. Themes are theme objects; `/languages` lists the languages.

Breaking: removed `codeTokens`; the `--editor-code-*` variables' defaults are in `@editor-components/react`'s `tokens.css`.
