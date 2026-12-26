---
"@editor-components/mentions": patch
---

The mention chip writes `toDOM`'s `data-*`, so a copy parses back; Backspace un-mentions a name ending in an emoji whole; the date picker ignores Enter while composing.
