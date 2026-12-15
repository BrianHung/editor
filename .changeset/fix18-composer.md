---
"@editor-components/composer": minor
---

Breaking (API freeze): `isEmpty`, `isPending` and `attachmentToText` are `isComposerEmpty`, `isSending` and `convertAttachmentToText`. Enter while an input method composes never sends or splits; attachments added across a gap keep their files; `canSend` reads `ready` once.
