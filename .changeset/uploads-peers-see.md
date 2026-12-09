---
"@editor-components/core": minor
"@editor-components/media": minor
"@editor-components/react": patch
---

Uploads other peers can follow: a block filling in from a file keeps the file's name (`uploadName`) and a lease (`uploadLease`) in the document beside its `upload` id. Every peer shows "Uploading…" with the name; a failed upload stays marked for everyone, with Retry on the uploader's peer and Remove on the others; and when the uploader's lease goes two minutes unrenewed (it closed the page), the others show "Upload didn't finish", with Remove. `mediaUploadAt` gains `name` and the `stale` status, `MediaStatus` and `data-status` gain `stale`, `useMediaBlock()` gains `uploadName`, `canRetry` and `remove`, and `MediaLabels` gains `stale` and `remove`. Core adds `defineFilePasteHandler` and `defineFileDropHandler`, which give pasted and dropped files to handlers in priority order; media takes its files through them.
