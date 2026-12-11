---
"@editor-components/code-block": minor
---

First release. Code blocks with a language, indenting, soft wrap and a caption, and for React a header with a language menu (`useCodeLanguageMenu`), Copy and Wrap. Its Markdown rules are in `/markdown`.

Breaking: `languageLabel`, `normalizeLanguage`, `codeCaptionFocusOf` and `clearCodeCaptionFocus` are no longer exported; `useCodeBlock().label` is the header's label, and commands store a language normalized.

`defineCodeBlock()` adds the `"code"` block type to core's `blockTypes`, so `/` menus, "Turn into" and toolbars offer code blocks wherever the extension is.

`useCodeBlock().copy` copies the block's own text, so Copy works in a block drawn without a view (`Editor.Static`).
