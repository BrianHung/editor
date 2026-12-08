---
"@editor-components/toolbar": patch
"@editor-components/find": patch
"@editor-components/block-handle": patch
"@editor-components/react": patch
---

The bubble menu waits for a selection made while the text or the menu has focus, so one that find selected doesn't open it when Escape gives the text back. Find brings a match into view inside what scrolls it, clear of that scroller's scroll padding. A tap shows no block handle, as a finger hovers nothing. `scrollerOf` returns an `HTMLElement`, and theme.css has `editor-scroll-fade`, a row that fades out at the ends it can scroll toward.
