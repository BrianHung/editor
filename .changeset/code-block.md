---
"@editor-components/code-block": minor
---

First release. Code blocks with a language, indenting, soft wrap and a caption, and for React a header with a language menu (`useCodeLanguageMenu`), Copy and Wrap. Its Markdown rules are in `/markdown`.

Breaking: `codeCaptionFocusOf` and `clearCodeCaptionFocus` are no longer exported. `languageLabel(id)` and `normalizeLanguage(text)` are, from the root entry, for a header of your own without React; `useCodeBlock().label` is the header's label in React, and commands store a language normalized.

`defineCodeBlock()` adds the `"code"` block type to core's `blockTypes`, so `/` menus, "Turn into" and toolbars offer code blocks wherever the extension is.

`useCodeBlock().copy` copies the block's own text, so Copy works in a block drawn without a view (`Editor.Static`).

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeCodeLanguageMenu`, `codeBlockToParagraph`, `indentCode`, `leaveAfterBlankLines`, `newlineKeepingIndent`, `outdentCode` are now `Command` values, so write `closeCodeLanguageMenu(state, dispatch)` and bind `closeCodeLanguageMenu` in a keymap, not `closeCodeLanguageMenu()`.
