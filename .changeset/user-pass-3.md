---
"@editor-components/toolbar": patch
"@editor-components/find": patch
"@editor-components/block-handle": patch
"@editor-components/react": patch
---

`dismissBubbleMenu()` puts the bubble menu away for the selection as it is, until it changes, for one the person didn't make, as find leaves its match selected as it closes. Find brings a match into view inside what scrolls it, clear of that scroller's scroll padding. A tap shows no block handle, as a finger hovers nothing. `scrollerOf` returns an `HTMLElement`, and theme.css has `editor-scroll-fade`, a row that fades out at the ends it can scroll toward.
