---
"@editor-components/react": minor
---

Breaking since `1.0.0-alpha.0`: `Editor.Root`, `Editor.Content`, `Editor.Provider` and `Editor.Static` are the parts; node and mark views as components; hooks for commands, keymaps, compartments, modes and effects. The state lives in a store outside React, read with `useSyncExternalStore`. `BubbleMenu`, `Toolbar` and `SuggestionMenu` moved to `@editor-components/toolbar` and `@editor-components/autocomplete`. Stylesheets: `tokens.css`, `theme.css`, `shadcn.css`, `content.css` and measured styles under `styles/<name>.css`; the shadcn registry is served from the docs site.

Tokens for what is inside a box of text: `--editor-code-block-font-size`, `-line-height` and `-margin-block`, `--editor-quote-border` and `--editor-quote-foreground`, and `--editor-h1-line-height`. `claude.css` and `chatgpt.css` set them, measured, inside a message composer.
