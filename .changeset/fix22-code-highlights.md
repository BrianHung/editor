---
"@editor-components/code-highlights": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): the options no longer expose `@pierre/highlights`' own types. `Highlights` is `CodeHighlighter`, the four members the plugin calls; `options` is `theme`, one theme or `{ light, dark }` in one `light-dark()` color (by default the highlighter's own light and dark themes); `HighlightsLanguage` is `CodeLexer`; `CodeTheme` is new. `defineCodeHighlights` returns `Extension<never, never>`.
