---
"@editor-components/table-of-contents": patch
---

`useActiveHeading` watches a heading's new element when the old one is redrawn (wrapped in a quote), though the headings themselves didn't change.
