---
"@editor-components/react": patch
---

content.css: a media block whose upload went stale (its uploader left mid-upload) keeps the placeholder box it was uploading in, rather than collapsing to a line of text.
