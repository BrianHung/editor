---
"@editor-components/markdown": patch
---

Streamed front matter no longer shows as a rule and a heading: the stream holds back while it may still be front matter and skips it once closed, as `parse` does. Whitespace at the end of a textblock is written as a reference (`&#32;`), as leading whitespace is, so it survives a round trip.
