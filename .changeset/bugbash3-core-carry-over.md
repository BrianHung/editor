---
"@editor-components/core": patch
---

`parseContent` (and so `createState`, `setContent` and a message's `content`) carries a node from a schema with types this one lacks through its HTML, as a paste would, instead of throwing `Unknown node type`: a heading sent from a box that has them comes in as a paragraph where there are none.
