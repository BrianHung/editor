---
"@editor-components/composer": minor
---

An upload's progress is no longer in the editor's state: it is a store (`uploadProgressOf(state)`), and `Composer.AttachmentProgress` reads it through `useAttachmentProgress()`. A progress tick makes no transaction and redraws only the bar, not the editor. `Attachment.progress` is gone.
