---
"@editor-components/code-block": minor
---

First release. Code blocks with a language, indenting, soft wrap and a caption, and for React a header with a language menu (`useCodeLanguageMenu`), Copy and Wrap. Its Markdown rules are in `/markdown`.

Breaking: `languageLabel`, `normalizeLanguage`, `codeCaptionFocusOf` and `clearCodeCaptionFocus` are no longer exported; `useCodeBlock().label` is the header's label, and commands store a language normalized.
