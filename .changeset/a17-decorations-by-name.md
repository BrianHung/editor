---
"@editor-components/find": minor
"@editor-components/extensions": patch
---

Find draws its matches itself, by name for `decorationAttributes` (`search-match`, `search-match-active`, with `data-search-match`), in place of prosemirror-search's own classes, and keeps a match brought into view below a find bar over the text (`find.cover`, which `Find.Root` calls). The drop cursor takes its class from the `drop-cursor` entry.
