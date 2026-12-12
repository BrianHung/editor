---
"@editor-components/code-highlights": minor
---

First release. Syntax highlighting for code blocks with `@pierre/highlights` (a peer): an edit re-tokenizes only the code blocks it touched, and in each only the lines it changed, mapping every other decoration through it. The state holds the decorations and each editor's own tokenizers, made when the state is, so two editors from one extension never share one, and destroying one frees only its own; a dry run or a state never shown can't put highlighting out of step. Themes are theme objects; `/languages` loads each of Pierre's languages by name (`pierreLanguage`). Every editor made from one `defineCodeHighlights` shares what it loads: Pierre, loaded again after a failed load, and each language's painter.

Breaking: removed `codeTokens`; the `--editor-code-*` variables' defaults are in `@editor-components/react`'s `tokens.css`.

The theme (its options and block colors) is in each editor's state, carried by the effect that brings a language's tokens or Pierre, so `apply` reads no variable a view writes; each paint in a transaction is read, in order.

A plugin view frees the tokenizers of the state it drew, never the live state's (prosemirror-view sets a new state before it destroys the plugin views), and leaves them to a new view made for the same state.
