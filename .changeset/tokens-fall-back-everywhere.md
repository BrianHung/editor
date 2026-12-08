---
"@editor-components/react": patch
---

No token in `tokens.css` is set from another any more. The 42 that followed one (`--editor-toolbar-background` the menu's background, `--editor-code-line-number-foreground` `--editor-muted`, `--editor-list-item-gap` `--editor-block-gap`, the fourth to sixth list levels the first three, and the rest) are unset and fall back where they are used, so a style that sets the token they follow on its own element now reaches them; before, they kept the root's value. A test fails on any token in `tokens.css` or `shadcn.css` set from another. `tokens.stylex.ts` loses the same 42, and `theme.css`'s utilities for them carry the fallbacks.
