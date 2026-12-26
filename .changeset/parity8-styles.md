---
"@editor-components/react": patch
"@editor-components/comments": patch
---

Commented text can be underlined: `--editor-comment-underline` (a border, `none` by default) and `--editor-comment-underline-offset`. The Notion style underlines it in yellow as Notion does, caps its `/` and `@` menus at 40% of the window's height, and draws the comment box under the selection as Notion's one-line row (`[data-slot=comment-popover]`, `--editor-comment-composer-width`).
