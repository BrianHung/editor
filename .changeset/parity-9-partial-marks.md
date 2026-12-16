---
"@editor-components/core": minor
---

A selection only partly marked is not marked: `isActive` says a mark is on only when it covers the whole selection (whitespace aside), and `toggleMark` adds it to all of a partly marked selection rather than taking it off, as Google Docs and Notion do. Every mark extension and `Toolbar.Mark` follow.
