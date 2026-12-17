---
"@editor-components/media": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): `image()`, `video()`, `file()`, `mediaBlock()` and `mediaUpload()` replace their `define` names, and `image()`, `video()` and `file()` bring their Markdown rules; the `/markdown` entry and `defineMediaMarkdown` are gone. `uploadPresence` is the exported facet: `uploadPresence.of(presence)` replaces `defineUploadPresence(presence)`. From `/react`, `image()`, `video()` and `file()` are the features with their views, in place of `defineImageViews()`, `defineVideoViews()` and `defineFileViews()`.
