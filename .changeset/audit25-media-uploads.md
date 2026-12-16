---
"@editor-components/media": patch
---

Uploads settle into every copy of their block. A replacement started while another upload runs in the block takes over every block that upload runs in, copies taken meanwhile and pasted later included, so none is left marked "stale"; replacing a block a new upload is still putting in fails as that upload would, marked for Retry, rather than leaving an empty block with the failed file's name; and a replacement started on a copy goes back to what the copy had. A file block copied while it uploads keeps its name.
