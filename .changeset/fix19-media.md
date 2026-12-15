---
"@editor-components/media": patch
---

A block still uploading keeps its upload through the clipboard's HTML (`data-upload`, `data-upload-name`), so a copy of it takes the file when it lands. Setting an image's alt to what it is adds no undo step.
