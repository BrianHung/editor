---
"@editor-components/message": minor
---

First release. A message shown, not edited: `Message.Root` draws a document, its JSON or Markdown with the same extension as the box that wrote it, on a server too, and streams Markdown token by token.

Breaking (API freeze, see `docs/api-freeze.md`): `Message.Root` takes `render`.
