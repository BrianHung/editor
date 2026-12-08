---
"@editor-components/react": patch
---

`--editor-tooltip-muted`, `--editor-tooltip-key-foreground`, `--editor-menu-highlight-muted` and `--editor-language-search-placeholder` are unset in `tokens.css` and fall back where they are used, so a style that sets the token they follow on its own element (`--editor-tooltip-muted`, `--editor-menu-muted`) reaches them. Before, they took the root's value: a style's tooltip keys could be near-invisible in dark. `theme.css` adds `text-editor-menu-highlight-muted`.
