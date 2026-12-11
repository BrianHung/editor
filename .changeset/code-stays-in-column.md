---
"@editor-components/react": patch
---

content.css: a code block's long lines no longer widen the column where the editor is sized by its content (a flex or grid item, as on a phone). The block takes the column's width and scrolls, or wraps per `--editor-code-white-space`, inside it; at desktop width it looks as before.
