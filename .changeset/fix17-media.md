---
"@editor-components/media": patch
---

A replacement upload puts its new source in when the editor's mode changed while it ran, instead of resolving `true` with the old file still there. A copy of a block pasted while it uploads takes the upload's source too, rather than staying marked uploading. A link given over an upload clears the upload's file name with its id. An image draws only a safe source, as video and file blocks do. `uploadMedia` makes no preview URL when the editor has no uploads to run them.
