---
"@editor-components/react": patch
---

content.css: a top-level list's lines (bullets, numbers, to-dos, toggles, flat lists) take `--editor-block-padding-inline` only before their markers, so they run to the column's end, as Notion's do, rather than stopping that far short of it. With the default inset of 0 nothing moves.
