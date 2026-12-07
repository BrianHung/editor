---
"@editor-components/extensions": minor
"@editor-components/table": patch
"@editor-components/media": patch
---

Copy and paste with other apps: `defineClipboard`, part of `defineBasicExtension`. Pasted from Word, Google Docs, Notion and web pages, lists nest, to-dos stay to-dos, tables keep their cells, monospace lines become code, and headings and links lose the bold and underline those apps write on them; Notion's own clipboard data gives its toggles, callouts, colors and code languages. Pasted colors are dropped unless `defineColor({ paste: matchPalette(palette) })` maps them to a palette. Copied HTML has to-dos as checkbox lists, code with a `language-*` class and bordered tables, and copied text has list markers and tab-separated rows. A table cell pasted with several paragraphs keeps them as lines, and a media block drawn for a paste no longer throws.
